# Security Specification — Esport Peninjauan

## 1. Data Invariants
1. **Admin Authority**: Only verified Super Admins (`jrlimoweb@gmail.com` or an active `committee_users` doc with `role == 'super_admin'`) may create/edit/archive `seasons`, manage `committee_users`, or delete cross-division records.
2. **Division Isolation (RBAC)**:
   - `panitia_pubgm` can create/update teams, players, match results, match player logs, and team documents strictly where `game == 'pubgm'`.
   - `panitia_ml` can create/update teams, players, bracket matches, and team documents strictly where `game == 'ml'`.
   - `panitia_ff` can create/update teams, players, match results, match player logs, and team documents strictly where `game == 'ff'`.
3. **Email Verification Enforcement**: Every authenticated check requires `request.auth.token.email_verified == true`.
4. **PII Isolation**: `committee_users` contains email addresses and is unreadable publicly; only Admins can list/read all, and a signed-in user can only `get` their own normalized email document. `documents` with `category == 'team_doc'` (payment proof / identity files) are strictly restricted to Admins and the corresponding game's panitia.
5. **Temporal & Creator Integrity**: `createdAt == request.time`, `updatedAt == request.time`, and `createdBy == request.auth.uid` on creation; `createdAt` and `createdBy` are immutable on update.
6. **Document & Array Boundaries**: All IDs match `^[a-zA-Z0-9_-]+$` (`<= 128` chars), all strings have bounded `.size()`, `playerNames` array is bounded to `1..5` strings, and uploaded files are capped at `5242880` bytes (`<= 15` chunks).

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Season Write**: Unauthenticated client attempts `setDoc('/seasons/s99', { ... })`.
2. **Role Escalation via Self-Registration**: Unregistered or `panitia_pubgm` user attempts `setDoc('/committee_users/attacker@gmail.com', { role: 'super_admin' })`.
3. **Spoofed Unverified Email**: Authenticated user with `email_verified: false` and `email: 'jrlimoweb@gmail.com'` attempts admin write.
4. **Cross-Division Team Creation**: `panitia_pubgm` attempts to register a team with `game: 'ml'`.
5. **Cross-Division Bracket Tampering**: `panitia_ff` attempts to update `/ml_brackets/m1` scores.
6. **Shadow Field Injection on Match Result**: `panitia_pubgm` sends `match_results` create payload with extra `isHacked: true` key.
7. **PII Scraping of Committee List**: Public or `panitia_pubgm` user runs `list` on `/committee_users`.
8. **Private Payment/ID Document Read by Public**: Unauthenticated user attempts `get` on `/documents/teamdoc1` where `category == 'team_doc'`.
9. **Resource Poisoning / Oversized Team Name**: `panitia_ml` sends a 10KB string in `teams.name` or `1.5KB` document ID.
10. **Unbounded Array Injection**: `panitia_ff` sends `playerNames` with 25 elements or non-string element `[123]`.
11. **Backdated Timestamp Spoofing**: `panitia_pubgm` sends custom past `createdAt` instead of `request.time`.
12. **Immutable Owner Tampering**: `panitia_ml` updates a team and attempts to change `createdBy` or `game` or `seasonId`.
