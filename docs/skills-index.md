# Design skills index

## Audit status

Checked on 2026-11-09. The repository has no `skills/` directory and no project `SKILL.md` files. The project `.claude/` directory contains only `launch.json`. The requested design skills were not found in the inspected project or local Claude/Codex skill directories. No extra project skills were present to learn.

Because the skill sources are absent, this document records the requested routing targets and missing source paths only. It does not infer procedures, constraints, outputs, tool usage, or skill pairings from skill names. Read the actual source before relying on it.

## Routing table

| Request type           | Skill target named by the user | File to read first                          | Pairing                                           |
| ---------------------- | ------------------------------ | ------------------------------------------- | ------------------------------------------------- |
| Frontend design        | `frontend-design`              | `skills/frontend-design/SKILL.md` (missing) | `CẦN XÁC NHẬN` from `master-skills`               |
| Design craft           | `design-craft`                 | `skills/design-craft/SKILL.md` (missing)    | `CẦN XÁC NHẬN` from `master-skills`               |
| UI styling             | `ui-styling`                   | `skills/ui-styling/SKILL.md` (missing)      | `CẦN XÁC NHẬN` from `master-skills`               |
| UI/UX planning         | `ui-ux-pro-max`                | `skills/ui-ux-pro-max/SKILL.md` (missing)   | `CẦN XÁC NHẬN` from `master-skills`               |
| Design system          | `design-system`                | `skills/design-system/SKILL.md` (missing)   | `CẦN XÁC NHẬN` from `master-skills`               |
| Brand work             | `brand`                        | `skills/brand/SKILL.md` (missing)           | `CẦN XÁC NHẬN` from `master-skills`               |
| General design         | `design`                       | `skills/design/SKILL.md` (missing)          | `CẦN XÁC NHẬN` from `master-skills`               |
| Banner design          | `banner-design`                | `skills/banner-design/SKILL.md` (missing)   | `CẦN XÁC NHẬN` from `master-skills`               |
| Slides                 | `slides`                       | `skills/slides/SKILL.md` (missing)          | `CẦN XÁC NHẬN` from `master-skills`               |
| Skill routing overview | `master-skills`                | `skills/master-skills/SKILL.md` (missing)   | This is the requested routing source; unavailable |

## Requested skill extraction

Each row below contains the six requested extraction fields. `CẦN XÁC NHẬN` means the source file was not present, so its contents cannot be stated reliably.

| Skill             | Khi nào dùng | Đầu vào cần có | Quy trình từng bước | Ràng buộc và điều cấm | Định dạng đầu ra | Script/công cụ và cách chạy |
| ----------------- | ------------ | -------------- | ------------------- | --------------------- | ---------------- | --------------------------- |
| `frontend-design` | CẦN XÁC NHẬN | CẦN XÁC NHẬN   | CẦN XÁC NHẬN        | CẦN XÁC NHẬN          | CẦN XÁC NHẬN     | CẦN XÁC NHẬN                |
| `design-craft`    | CẦN XÁC NHẬN | CẦN XÁC NHẬN   | CẦN XÁC NHẬN        | CẦN XÁC NHẬN          | CẦN XÁC NHẬN     | CẦN XÁC NHẬN                |
| `ui-styling`      | CẦN XÁC NHẬN | CẦN XÁC NHẬN   | CẦN XÁC NHẬN        | CẦN XÁC NHẬN          | CẦN XÁC NHẬN     | CẦN XÁC NHẬN                |
| `ui-ux-pro-max`   | CẦN XÁC NHẬN | CẦN XÁC NHẬN   | CẦN XÁC NHẬN        | CẦN XÁC NHẬN          | CẦN XÁC NHẬN     | CẦN XÁC NHẬN                |
| `design-system`   | CẦN XÁC NHẬN | CẦN XÁC NHẬN   | CẦN XÁC NHẬN        | CẦN XÁC NHẬN          | CẦN XÁC NHẬN     | CẦN XÁC NHẬN                |
| `brand`           | CẦN XÁC NHẬN | CẦN XÁC NHẬN   | CẦN XÁC NHẬN        | CẦN XÁC NHẬN          | CẦN XÁC NHẬN     | CẦN XÁC NHẬN                |
| `design`          | CẦN XÁC NHẬN | CẦN XÁC NHẬN   | CẦN XÁC NHẬN        | CẦN XÁC NHẬN          | CẦN XÁC NHẬN     | CẦN XÁC NHẬN                |
| `banner-design`   | CẦN XÁC NHẬN | CẦN XÁC NHẬN   | CẦN XÁC NHẬN        | CẦN XÁC NHẬN          | CẦN XÁC NHẬN     | CẦN XÁC NHẬN                |
| `slides`          | CẦN XÁC NHẬN | CẦN XÁC NHẬN   | CẦN XÁC NHẬN        | CẦN XÁC NHẬN          | CẦN XÁC NHẬN     | CẦN XÁC NHẬN                |
| `master-skills`   | CẦN XÁC NHẬN | CẦN XÁC NHẬN   | CẦN XÁC NHẬN        | CẦN XÁC NHẬN          | CẦN XÁC NHẬN     | CẦN XÁC NHẬN                |

## Supporting files and tree

No `references/`, `scripts/`, or `assets/` folders belonging to the requested project skills were found because the project `skills/` directory is absent. Consequently, there are no skill-linked reference files or skill scripts/assets to enumerate.

```text
D:\AppLuyenTiengAnh\
├── .claude/
│   └── launch.json
├── docs/
│   ├── CONTENT.md
│   ├── DATABASE.md
│   ├── TESTING.md
│   ├── languages.md
│   └── skills-index.md   # created by this task
└── skills/               # missing
    ├── frontend-design/
    ├── design-craft/
    ├── ui-styling/
    ├── ui-ux-pro-max/
    ├── design-system/
    ├── brand/
    ├── design/
    ├── banner-design/
    ├── slides/
    └── master-skills/
```

The names shown under the missing `skills/` path are the names requested for the audit, not directories found on disk.

## Pairing and conflicts

The `master-skills` routing table is unavailable, so no skill combinations or precedence rules can be confirmed. Potential conflicts between general and specialized skills also remain `CẦN XÁC NHẬN` until their source files are added.

## Self-check status

The requested Vietnamese café landing-page exercise was not run. There is no available skill procedure or checklist to follow and audit against. Creating an example based on guessed rules would violate the instruction to learn only from skill files. Re-run this exercise after the skill sources and any referenced files are added.

## Codex tool substitutions

The requested skill files are missing, so no Claude-only tool dependencies could be identified. If a future source names Claude-only tools, document a Codex substitution only after reading that source; do not assume an equivalent workflow in advance.
