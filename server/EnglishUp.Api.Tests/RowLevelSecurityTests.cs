using System.Reflection;
using EnglishUp.Api.Data;
using EnglishUp.Api.Data.Migrations;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.EntityFrameworkCore.Migrations.Operations;

namespace EnglishUp.Api.Tests;

/// <summary>
/// Supabase serves every table in <c>public</c> to its Data API roles unless Row Level Security hides the rows.
/// The API itself connects as the tables' owner, so these rules only shut the Data API out.
/// </summary>
public class RowLevelSecurityTests
{
    private static string SqlOf(IEnumerable<MigrationOperation> operations) =>
        string.Join("\n", operations.OfType<SqlOperation>().Select(o => o.Sql));

    private static List<(string Id, Migration Migration)> Migrations() =>
        typeof(AppDbContext).Assembly.GetTypes()
            .Where(t => typeof(Migration).IsAssignableFrom(t) && !t.IsAbstract)
            .Select(t => (Id: t.GetCustomAttribute<MigrationAttribute>()?.Id, Type: t))
            .Where(m => m.Id is not null)
            .Select(m => (m.Id!, (Migration)Activator.CreateInstance(m.Type)!))
            .OrderBy(m => m.Item1, StringComparer.Ordinal)
            .ToList();

    [Fact]
    public void TheMigrationHidesEveryTableFromTheDataApiRoles()
    {
        var up = SqlOf(new RowLevelSecurity().UpOperations);
        Assert.Contains("FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public'", up);
        Assert.Contains("ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY", up);
        Assert.Contains("REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated", up);
        Assert.Contains("REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated", up);
        // Tables added by later migrations start without grants for those roles.
        Assert.Contains("ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated", up);
        // A plain PostgreSQL database has no Supabase roles; the revokes are skipped there instead of failing.
        Assert.Contains("IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')", up);

        var down = SqlOf(new RowLevelSecurity().DownOperations);
        Assert.Contains("DISABLE ROW LEVEL SECURITY", down);
        Assert.Contains("GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated", down);
    }

    [Fact]
    public void ItRunsAfterEveryTableExistsAndLaterTablesEnableItToo()
    {
        var migrations = Migrations();
        var index = migrations.FindIndex(m => m.Id.EndsWith("_RowLevelSecurity", StringComparison.Ordinal));
        Assert.True(index > 0, "The RowLevelSecurity migration is missing.");

        // Every table created before it is covered by its loop over pg_tables.
        Assert.Contains(migrations.Take(index), m => m.Migration.UpOperations.OfType<CreateTableOperation>().Any());

        // A table created afterwards must switch Row Level Security on in its own migration.
        foreach (var (id, migration) in migrations.Skip(index + 1))
        {
            var sql = SqlOf(migration.UpOperations);
            foreach (var table in migration.UpOperations.OfType<CreateTableOperation>())
                Assert.True(sql.Contains($"\"{table.Name}\" ENABLE ROW LEVEL SECURITY", StringComparison.Ordinal),
                    $"{id} creates {table.Name} without ALTER TABLE \"{table.Name}\" ENABLE ROW LEVEL SECURITY.");
        }
    }
}
