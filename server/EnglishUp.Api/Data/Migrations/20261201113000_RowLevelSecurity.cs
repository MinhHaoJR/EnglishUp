using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace EnglishUp.Api.Data.Migrations
{
    /// <summary>
    /// Shuts Supabase's Data API out of the app's tables. Supabase grants its <c>anon</c> and <c>authenticated</c>
    /// roles every table in <c>public</c>, and PostgREST serves them to anyone holding the project's publishable
    /// key, which here would include password hashes and the keys that sign sign-in tokens. Row Level Security
    /// without policies hides every row from those roles, and their grants are taken back, for future tables too.
    /// The API is not affected: it connects as the tables' owner, which Row Level Security does not bind.
    /// </summary>
    public partial class RowLevelSecurity : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(UpSql);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(DownSql);
        }

        /// <summary>The roles exist only on Supabase, so a plain PostgreSQL database just gets Row Level Security.</summary>
        private const string UpSql = """
            DO $$
            DECLARE
                t record;
            BEGIN
                FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
                    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
                END LOOP;
                IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
                    AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
                    REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
                    REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
                    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
                    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
                END IF;
            END $$;
            """;

        /// <summary>Puts back Supabase's defaults.</summary>
        private const string DownSql = """
            DO $$
            DECLARE
                t record;
            BEGIN
                FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
                    EXECUTE format('ALTER TABLE public.%I DISABLE ROW LEVEL SECURITY', t.tablename);
                END LOOP;
                IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
                    AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
                    GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
                    GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
                    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
                    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated;
                END IF;
            END $$;
            """;
    }
}
