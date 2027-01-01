# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [5.31.0] - 2027-01-01

### Added

- Add a privacy notice (#143)

### Changed

- Bump transformers, docutils and filelock for security advisories (#129)
- Bump the python group across 1 directory with 7 updates (#130)
- Bump minimatch and rimraf in /site (#132)
- Bump postcss-selector-parser from 7.1.6 to 7.2.1 in /site (#133)
- Bump es-toolkit from 1.51.0 to 1.54.0 in /site (#135)
- Bump the python group with 2 updates (#136)
- Stop offering numpy 2.4 while PaddleX caps it (#137)
- Bump python-dotenv from 1.2.4 to 1.2.5 in the python group (#138)
- Bump tar from 8.1.10 to 8.2.3 in /site (#140)
- Bump js-yaml from 4.3.2 to 4.3.3 in /site (#141)
- Bump glob from 15.0.10 to 15.0.20 in /site (#142)
- Bump minimatch from 11.0.18 to 11.0.31 in /site (#139)
- Record the Armenian weights version; new manifest header (#144)

## [5.30.1] - 2026-12-22

### Added

- Add share cards, structured data and a sitemap line in robots.txt (#118)

### Changed

- Bump the python group with 4 updates (#116)
- An article on v7 and v8 of the Armenian recogniser (#117)
- Bump the python group with 4 updates (#119)

### Fixed

- Update site npm lockfile and pin tar to 8.x for security advisories (#126)

## [5.30.0] - 2026-11-18

### Changed

- Read with v8, v7 fine-tuned on italic books (#115)

## [5.29.1] - 2026-11-17

### Fixed

- Stop sending scanned PDFs to triage as JavaScript, with sillybos 6.0.3 (#114)

## [5.29.0] - 2026-11-17

### Changed

- Refuse a file whose tags claim more data than it holds, with sillybos 6 (#113)

## [5.28.0] - 2026-11-16

### Changed

- Take paddleocr 3.7 so PP-OCRv6 recognisers load (#107)
- Put hye-paddle back in the register table, now run on all (#108)
- Stretch a faint page to full contrast before detection (#112)

## [5.27.0] - 2026-11-16

### Changed

- Score a candidate model's spans beside the released one's (#105)
- Ship v7 through library 0.12 and move the register table (#106)

## [5.26.0] - 2026-11-15

### Changed

- Bump the python group with 3 updates (#98)
- Take soupsieve 4.1 for CVE-2026-126190 (#100)
- Pass over CVE-2026-126191 in soupsieve 2.10 (#101)
- The tsh and dzh gap in ISO 9984, with counts and a companion article (#99)
- Bump the python group with 5 updates (#102)
- Fold each region with the page as context (#104)

## [5.25.0] - 2026-11-04

### Changed

- Refuse a TIFF whose tags contradict each other, with sillybos 5 (#97)

## [5.24.1] - 2026-11-03

### Changed

- Manage the development environment with uv and commit uv.lock (#94)
- Bump numpy from 2.3.5 to 2.4.6 in the python group (#95)
- Two articles, the threat behind sillybos and the advisory watch (#93)

### Fixed

- Hold a refused file in the triage queue with its reason (#96)

## [5.24.0] - 2026-11-01

### Changed

- Take sillybos 4, which holds a page to a ceiling on either side (#92)

## [5.23.0] - 2026-11-01

### Changed

- Take sillybos 3, which refuses rare codings and the PDF features a scan never has (#91)

### Fixed

- List sillybos among the tools on the home page (#90)

## [5.22.0] - 2026-11-01

### Changed

- The security watch at /security/, and sillybos as a product (#89)

## [5.21.0] - 2026-11-01

### Changed

- Grant permissions per job and pass the branch through env (#87)
- Decide with sillybos before any decoder opens a scan (#88)

## [5.20.2] - 2026-11-01

### Fixed

- Check a scan before any decoder opens it, and stream PDF pages (#86)

## [5.20.1] - 2026-10-31

### Changed

- Patch markdown-it and fast-uri in the site's dev tools (#84)

### Fixed

- Require Pillow 13 and withdraw the marker extra (#85)

## [5.20.0] - 2026-10-31

### Changed

- Article on searching Syriac by its consonants (#81)
- Tetrak.dev introduces Tetrak, its tools and its services (#82)
- Turn pages upright before OCR with --orient (#83)

## [5.19.0] - 2026-10-25

### Changed

- Keep every candidate's transcript and list the queue locally (#80)

## [5.18.2] - 2026-10-24

### Fixed

- Make ocr --output name the one requested format, or refuse several (#79)

## [5.18.1] - 2026-10-24

### Fixed

- Skip the quality gate for a winner outside the Latin script (#78)

## [5.18.0] - 2026-10-24

### Changed

- Article on measuring the Armenian fold release by release (#73)
- Bump transitive npm dependencies flagged by Dependabot (#74)
- Follow-up article on page orientation for Armenian (#75)
- Link Empire on Trial to the Armenian Institute project page (#76)
- Carry positioned spans out of the backends and measure their reading order (#77)

## [5.17.0] - 2026-10-16

### Added

- Add claude-haiku, the smaller model, as its own backend (#71)

### Changed

- Article on reading a page's orientation from its ink (#70)

## [5.16.0] - 2026-10-16

### Added

- Add further reading to the fold article

### Changed

- Drop the average bars from the research walkthrough
- Fold installation into a three-step tutorial
- Move the house rules to AGENTS.md for any coding agent
- Telling classical from reformed Armenian by one letter
- Open the orthography article with the reform's history
- Transliterate for display, fold for finding
- Open the fold article with Tumanyan's four spellings
- Show the fold catching Thoumanian, Hovannes and Ovanes
- Use an ALA-LC ambiguity the 2022 table still has
- Describe what changed in ISO 9984 and ISO 9985 in 2026
- Open articles with a real-world example and end with further reading
- Write a CSV manifest of each file, as a beta

## [5.15.0] - 2026-10-09

### Changed

- Stop ignoring cntx's workspace folder
- When your training set has read your test set
- Deploy the API reference from the release, after the publish job
- Move the user guide to Sphinx and stub the site reference page
- Auto-local is no longer the best local engine
- Score the two-letter եւ and the ligature և as one

## [5.14.1] - 2026-10-04

### Changed

- Bring CLAUDE.md and the skills up to date after the split
- Correct the corpus skill's re-fit sequence and [published]
- Drop the unused Read the Docs config
- Move the Omeka stack out to tetrak-omeka
- Publish each release to PyPI as tetrak

### Fixed

- Report the real version and the real distribution name
- Correct the remaining distribution-name references

## Earlier releases

Releases up to and including the version this repository's first commit is
tagged with were developed in a private repository, and their history is not
published.
