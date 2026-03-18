## ADDED Requirements

### Requirement: Admin users page uses real backend data
The system SHALL provide an authenticated users list API and the Users page SHALL render backend user data instead of hard-coded demo rows.

#### Scenario: Admin loads users page successfully
- **WHEN** an authenticated admin requests the users list and opens the Users page
- **THEN** the backend MUST return the current users with username, role, active status, and created time
- **THEN** the Users page MUST render those rows in Chinese UI

#### Scenario: Non-admin cannot access users list
- **WHEN** an authenticated operator or viewer requests the users list API
- **THEN** the backend MUST reject the request with a forbidden response

### Requirement: Dashboard reflects near-real-time operating state
The dashboard SHALL refresh its key operating metrics automatically without requiring a full page reload.

#### Scenario: Dashboard auto-refreshes summary cards
- **WHEN** an authenticated user stays on the Dashboard page
- **THEN** the page MUST refresh total devices, online devices, and open alerts on a fixed polling interval
- **THEN** the refresh MUST avoid full-page navigation or blocking the whole screen with a loading state

#### Scenario: Dashboard communicates sync state
- **WHEN** the dashboard is polling summary data
- **THEN** the UI MUST show whether data is syncing or paused so users know the cards are live

### Requirement: Runbook matches current live-demo behavior
The runbook SHALL describe the current recommended simulator cadence and the expected UI behavior for local validation.

#### Scenario: Developer follows runbook for live demo
- **WHEN** a developer follows the documented startup and acceptance steps
- **THEN** the runbook MUST mention that recent online times display in local time
- **THEN** the runbook MUST mention that telemetry curves refresh in real time and that `--interval-seconds 0.5` is an optional smoother demo mode
