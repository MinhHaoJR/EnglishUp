"""Writes src/data/vocabulary-vstep.json: VSTEP topic vocabulary in its own catalogue section.

The headwords follow a VSTEP study word list the user shared (25/11/2026). Words already in any vocabulary file
(same headword, ignoring case, "a/an/the/to" and a plural "s") and repeats within the list were left out:
180 candidates, 58 already present, 122 added. Some list entries were normalised ("Excepted" -> except,
"Extra curriculum activities" -> extracurricular activities, "Pass some laws" -> pass a law), and the list's
wrong Vietnamese glosses were not reused ("access" is not "đề cập", "further education" is not "cao học").
The meanings, definitions, examples, levels and IPA were written for EnglishUp and reviewed; IPA is American and
left empty for phrases. Every example contains its headword.

Source: scripts/content/vstep-vocabulary.jsonl, one JSON object per line with topic code, word, pos, ipa,
meaning, definition, example and level. Run: python scripts/create-vstep-vocabulary.py
"""
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
SOURCE = ROOT / "scripts" / "content" / "vstep-vocabulary.jsonl"
OUT = ROOT / "src" / "data" / "vocabulary-vstep.json"
OTHER = ["vocabulary", "vocabulary-it", "vocabulary-phrasal", "vocabulary-collocations", "vocabulary-verbs",
         "vocabulary-synonyms"]
TOPICS = {
    "Q": "VSTEP: Reading and listening questions",
    "EW": "VSTEP: Education and work",
    "TC": "VSTEP: Travel and culture",
    "SF": "VSTEP: Society and family",
    "HL": "VSTEP: Health and lifestyle",
    "ENV": "VSTEP: Environment and disasters",
    "TECH": "VSTEP: Technology and crime",
    "MB": "VSTEP: Causes, effects and money",
}
LEVELS = {"A2", "B1", "B2", "C1"}


def key(word):
    w = re.sub(r"^(a|an|the|to)\s+", "", word.lower().strip()).replace("-", " ")
    return re.sub(r"(ies|es|s)$", "", w)


def main():
    existing = {key(w["word"]) for name in OTHER
                for w in json.loads((ROOT / "src" / "data" / f"{name}.json").read_text(encoding="utf-8"))}
    out, seen = [], set()
    for line in filter(None, (l.strip() for l in SOURCE.read_text(encoding="utf-8").splitlines())):
        r = json.loads(line)
        word = r["word"].strip()
        k = key(word)
        assert k not in existing, f"already in the catalogue: {word}"
        assert k not in seen, f"repeated: {word}"
        seen.add(k)
        assert r["level"] in LEVELS and r["topic"] in TOPICS, word
        assert word.lower() in r["example"].lower(), f"example lacks the headword: {word}"
        assert all(r[f].strip() for f in ("pos", "meaning", "definition", "example")), word
        slug = re.sub(r"[^a-z0-9]+", "-", word.lower()).strip("-")
        out.append({"id": f"v-vstep-{slug}", "word": word, "ipa": r["ipa"].strip(), "pos": r["pos"].strip(),
                    "meaning": r["meaning"].strip(), "definition": r["definition"].strip(),
                    "examples": [r["example"].strip()], "level": r["level"], "topic": TOPICS[r["topic"]]})
    ids = [w["id"] for w in out]
    assert len(set(ids)) == len(ids)
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(len(out), "VSTEP words")


main()
