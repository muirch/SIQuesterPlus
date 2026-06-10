# Test fixtures

**These files are immutable golden oracles. Never edit, regenerate, or "fix" them.**

All files were copied verbatim from the original SI repository
(https://github.com/VladimirKhil/SI, MIT License, Copyright 2002-2020 Vladimir Khil)
at upstream commit `87fb6563`.

| File | Origin | Role |
| --- | --- | --- |
| `SIGameTestNew.siq` | `test/Common/SIPackages.Tests/` | Primary v5 golden fixture — byte-identity oracle for content.xml re-emission |
| `SIGameTest.siq` | `test/Common/SIPackages.Tests/` | v4 fixture — exercises the v4→v5 upgrade path (atoms, legacy types, Texts/) |
| `test.siq` | `test/Common/SIPackages.Tests/` | Entry-name escaping fixture (cyrillic/space/bracket media names, `[Content_Types].xml`) |
| `AdvancedTypesTest.xml` | `test/Common/SIPackages.Tests/` | Question types with parameters (stake/secret/numberSet) |
| `ContentPlacementTest.xml` | `test/Common/SIPackages.Tests/` | Content item placement/duration/waitForFinish cases |
| `GlobalDataTest.xml` | `test/Common/SIPackages.Tests/` | v5 `global` authors/sources + `files` hashes |
| `ScriptTest.xml` | `test/Common/SIPackages.Tests/` | Custom question script (steps + step parameters) |
| `siq_5.xsd` | `assets/` | Format v5 schema — advisory only (two known upstream bugs, see docs/siq-format.md) |
| `ygpackage3.1.xsd` | `assets/` | Legacy v3/v4 schema, reference only |
