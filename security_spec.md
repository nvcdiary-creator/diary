# Security Specification — National Vigilance Centre Workload System

## 1. Data Invariants
1. **Strict 4-Tier Hierarchy Isolation**:
   - `admin`: Reads/manages all collections and user records.
   - `mahashakha`: Reads only `staffProfiles`, `workloadEntries`, and `complaintLogs` where `mahashakhaId` matches the caller's active `staffProfiles` record.
   - `shakha`: Reads only records where `shakhaId` matches the caller's active `staffProfiles` record.
   - `officer`: Reads/writes only their own `workloadEntries` and `complaintLogs` (`officerId == request.auth.uid`) and their own profile.
2. **PII Isolation**:
   - Email addresses are strictly stored in `/userPrivate/{userId}` and `/userInvites/{inviteId}`, never in `/staffProfiles/{userId}` or `/shakhaLeaders/{shakhaId}`.
3. **Privilege Escalation Prevention**:
   - Self-registered users without an admin-signed `userInvite` can ONLY create a `staffProfiles` document with `role == 'officer'` and `status == 'active'`.
   - Non-admin users cannot update `role`, `status`, `mahashakhaId`, `shakhaId`, or `supervisorId`.
4. **Inactive Account Lockout**:
   - Users whose `staffProfiles.status != 'active'` cannot read organizational lists or create/update workload or complaint entries.
5. **Temporal & Structural Integrity**:
   - `createdAt` must equal `request.time` on creation and remain immutable on update.
   - `updatedAt` must equal `request.time` on both creation and update.
   - All document IDs must satisfy `^[a-zA-Z0-9_\-]+$` and length `<= 128`.
   - All strings have explicit `.size()` bounds and BS dates match `^208[0-9]-[0-1][0-9]-[0-3][0-9]$`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read**: Unauthenticated client requests `get /workloadEntries/entry1`.
2. **Unverified email write**: Signed-in user with `email_verified: false` creates a `workloadEntries` doc.
3. **Self-assigned Admin role**: Non-admin user creates `/staffProfiles/{uid}` with `role: "admin"`.
4. **Self-promotion update**: Officer updates own `/staffProfiles/{uid}` changing `role` from `"officer"` to `"shakha"`.
5. **Cross-Shakha snooping (List)**: Shakha Chief of `shakha_1_a` lists `/workloadEntries` without filtering or filtering `shakhaId == "shakha_1_b"`.
6. **Cross-Mahashakha snooping**: Mahashakha Chief of `mahashakha_1` reads a `complaintLogs` document belonging to `mahashakha_2`.
7. **Officer reading colleague data**: Officer A reads Officer B's `workloadEntries` document in the same Shakha.
8. **Shadow ghost field injection**: Valid officer creates `workloadEntries` with extra unknown field `approvedByAdmin: true`.
9. **Spoofed officerId**: Officer A creates `workloadEntries` with `officerId: "officer_B_uid"`.
10. **PII scrape**: Non-admin user reads `/userPrivate/{otherUid}` or lists `/userInvites`.
11. **Oversized ID / Resource Poisoning**: Client writes `/workloadEntries/${"a".repeat(300)}` or injects 50KB `subject` string.
12. **Client-forged timestamp**: Client creates/updates `workloadEntries` with backdated `createdAt` or `updatedAt` not matching `request.time`.
