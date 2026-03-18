## ADDED Requirements

### Requirement: Dashboard shows dependency readiness for acceptance
The system SHALL expose current dependency readiness so an operator can quickly determine whether the environment is ready for manual acceptance.

#### Scenario: Authenticated user views dependency status
- **WHEN** an authenticated user opens the Dashboard page
- **THEN** the page MUST show readiness for Postgres, InfluxDB, and MQTT
- **THEN** each dependency MUST indicate whether it is configured or connected enough for acceptance

#### Scenario: Health endpoint reports MQTT state
- **WHEN** the frontend requests dependency health data
- **THEN** the backend MUST include MQTT status alongside Postgres and InfluxDB

### Requirement: Project includes a detailed manual acceptance test guide
The project SHALL include a detailed manual test document that a developer can execute step by step to verify the MVP.

#### Scenario: Developer follows manual test guide
- **WHEN** a developer opens the manual acceptance document
- **THEN** the document MUST describe prerequisites, startup order, core business scenarios, expected results, and troubleshooting hints
- **THEN** the document MUST be sufficient to manually validate the project without reading source code
