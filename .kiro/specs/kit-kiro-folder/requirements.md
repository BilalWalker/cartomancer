# Requirements Document

## Introduction

Block C of `docs/brief.md`. The kit ships its own `.kiro` folder in `kit/.kiro/`, so that a person who copies `kit/` and opens it in Kiro can build a map application from day one. The folder holds steering files, a spec template for a new map application, and two hooks. `kit/README.md` says where everything is. This spec adds no engine code and changes no engine behaviour.

## Glossary

- **Kit**: the folder `kit/` of this repository, copied as a whole by a kit user.
- **Kit_Kiro_Folder**: the folder `kit/.kiro/`.
- **Steering_Files**: the Markdown files in `kit/.kiro/steering/` that explain the engine and the views to an agent.
- **Steering_Facts_Test**: the automated test that compares the names and paths in the Steering_Files with the code and docs in `kit/engine`.
- **Spec_Template**: the requirements, design and tasks skeletons in `kit/.kiro/templates/new-application/` for a new map application.
- **Map_File_Hook**: the hook that checks a map file when it is saved.
- **Task_Hook**: the hook that runs the kit's tests after a spec task.
- **Hook_Script**: a script in `kit/scripts/hooks/` that a hook runs.
- **Map_File**: a file named `*.map.json` that holds one map in the format of `kit/engine/docs/map-file-format.md`.
- **Named_Item**: an API name, a style key or a file path written as inline code in a Steering_File.

## Requirements

### Requirement 1: Steering that states the engine's facts

**User Story:** As a kit user, I want steering files that tell an agent how the engine and views work, so that the agent builds my application correctly without reading the engine source.

#### Acceptance Criteria

1. THE Kit_Kiro_Folder SHALL contain Steering_Files with the front matter `inclusion: always`.
2. THE Steering_Files SHALL state the Map_File format: the top-level fields, the road kinds, the blocked area kinds and the rule that a file that does not fit the format is refused with a plain message.
3. THE Steering_Files SHALL state the screen convention: x grows right, y grows down, a heading is in degrees clockwise from the positive x axis.
4. THE Steering_Files SHALL list the public API of the `Engine` class and the three mount functions `mountMinimap`, `mountFullMap` and `mountTiltedView`, with the style keys an application may set.
5. THE Steering_Files SHALL state these rules for an application: logic reads no system clock, positions are fed to the engine with a timestamp in milliseconds, and an application never edits the engine to fit one application.
6. THE Steering_Files SHALL state how to run the engine tests, the kit's tests and the demo page, using the script names in the `package.json` files.
7. THE Steering_Files SHALL name no existing game or product.

### Requirement 2: Steering matches the code

**User Story:** As a kit maintainer, I want a test that fails when the steering names something that does not exist, so that the steering never drifts from the engine.

#### Acceptance Criteria

1. IF a Named_Item in a Steering_File is an API name that is not exported by `kit/engine/src/index.ts` or `kit/engine/src/views/index.ts`, is not a public method of `Engine`, and is not a field, option or script named in the engine docs or the `package.json` files, THEN THE Steering_Facts_Test SHALL fail and name the Steering_File and the Named_Item.
2. IF a style key listed in the Steering_Files is not a key of `STYLE_COLOR_FIELDS` or `STYLE_LINE_FIELDS` in `kit/engine/src/views/style.ts`, THEN THE Steering_Facts_Test SHALL fail and name the key.
3. IF a file path written as a Named_Item does not exist relative to `kit/`, THEN THE Steering_Facts_Test SHALL fail and name the path.
4. IF a colour or line style key of `style.ts` is missing from the Steering_Files, THEN THE Steering_Facts_Test SHALL fail and name the key.
5. WHEN the Steering_Facts_Test is given a steering text with an invented API name, an invented style key or an invented path, THE Steering_Facts_Test SHALL report each one.

### Requirement 3: Spec template for a new application

**User Story:** As a kit user, I want a spec template for a new map application, so that I start from the parts every such application needs.

#### Acceptance Criteria

1. THE Spec_Template SHALL contain a `requirements.md`, a `design.md` and a `tasks.md` skeleton.
2. THE Spec_Template SHALL cover these parts in each of the three documents: map, player movement, destination choice, guidance display, views and checks.
3. THE Spec_Template SHALL mark each place the kit user fills in with the text `<FILL IN: ...>`.
4. THE Spec_Template SHALL state in the requirements skeleton that the application does not change the engine, and that a missing engine feature is reported to the kit maintainer.
5. THE Spec_Template SHALL contain tasks that each end with a commit and run the kit's tests.
6. THE Spec_Template SHALL name no existing game or product.

### Requirement 4: Check a map file on save

**User Story:** As a kit user, I want a saved map file to be checked at once, so that I learn about a broken map before I run my application.

#### Acceptance Criteria

1. WHEN a Map_File is saved, THE Map_File_Hook SHALL run the Hook_Script that loads the file with the engine.
2. WHEN the file loads without errors, THE Hook_Script SHALL print one line that names the file, the road count and the number of roads left out because they cross a blocked area, and exit with code 0.
3. IF the file does not load, THEN THE Hook_Script SHALL write the plain error messages of the engine to the error output, name the file, and exit with code 1.
4. IF the file cannot be read or the saved path cannot be found in the hook input, THEN THE Hook_Script SHALL say so in plain words and exit with code 1.
5. WHEN a file that is not a Map_File is saved, THE Map_File_Hook SHALL not run the Hook_Script.

### Requirement 5: Run the kit's tests after a task

**User Story:** As a kit user, I want the kit's tests to run after each spec task, so that a task that breaks the engine or a map is noticed at once.

#### Acceptance Criteria

1. WHEN a spec task ends, THE Task_Hook SHALL run the engine tests and the kit's script tests.
2. WHEN every test passes, THE Hook_Script SHALL print one line with the number of checks that ran and exit with code 0.
3. IF a test fails, THEN THE Hook_Script SHALL write the name of the failed check group and the last 20 lines of its output to the error output and exit with code 1.
4. IF a test command cannot be started, THEN THE Hook_Script SHALL say which command and exit with code 1.

### Requirement 6: Tests for the hook scripts

**User Story:** As a kit maintainer, I want tests for the Hook_Scripts in the style of `scripts/hooks`, so that the hooks can be trusted.

#### Acceptance Criteria

1. THE Kit SHALL contain tests for the pure logic of each Hook_Script, run with `node --test`.
2. THE Kit SHALL contain a test that runs the map check Hook_Script against a valid map file and against a broken map file and compares the exit codes and the messages.
3. THE Kit SHALL contain a test that runs the Task_Hook Hook_Script with a stand-in test command that passes and one that fails.
4. THE Kit SHALL contain a test that reads each hook JSON file in the Kit_Kiro_Folder and checks that its trigger is valid, that its command names a Hook_Script that exists, and that the Map_File_Hook matches `*.map.json` paths only.

### Requirement 7: Kit README

**User Story:** As a person who finds the kit, I want a short README, so that I know what the kit is and how to start.

#### Acceptance Criteria

1. THE Kit SHALL contain `kit/README.md` that says in a few paragraphs what the kit is and that it needs no server, account or real-world map data.
2. THE `kit/README.md` SHALL give the commands to install, run the tests and start the demo.
3. THE `kit/README.md` SHALL name the locations of the Steering_Files, the Spec_Template and the hooks, and state that the Task_Hook runs on Node 22.6 or newer.
4. THE `kit/README.md` SHALL name no existing game or product.
