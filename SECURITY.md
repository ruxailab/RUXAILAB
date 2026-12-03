# Security Policy

Thank you for helping keep **UX Remote LAB** and its users safe!

## Supported Versions

We provide security updates for the **latest version only**. We encourage all users to keep their installations up to date.

## Reporting a Vulnerability

**Please do NOT report security vulnerabilities through public GitHub issues.**

### How to Report

Use GitHub's **Private Vulnerability Reporting** feature:

1. Go to the [Security tab](https://github.com/uramakilab/remote-usability-lab/security) of this repository
2. Click **"Report a vulnerability"**
3. Fill out the form with details about the vulnerability

> [!NOTE]
> If the "Report a vulnerability" button is not visible, private vulnerability reporting may need to be enabled by a maintainer.  
> **Maintainers**: Enable this in Repository Settings → Security → Private vulnerability reporting.

### What to Include

- Description of the vulnerability
- Steps to reproduce the issue
- Potential impact
- Any suggested fixes (optional)

### What to Expect

We will review your report and respond as soon as possible. The timeline for fixes depends on the severity and complexity of the issue.

## Disclosure

We follow coordinated disclosure practices. Once a fix is released, we will publish a security advisory crediting the reporter (unless they prefer to remain anonymous).

## Study membership writes

Client updates to a user document are restricted to that account or a superadmin.
For compatibility with existing study administration, a study owner or role-0
administrator can also update another member's references for that study only.
These writes include `studyMembershipUpdateId`; rules verify the administrator's
role against the actual study and restrict all changes to that study's entries
in `myTests`/`myAnswers` and the marker. Profile fields and other studies cannot
be changed through this exception. The marker itself grants no permissions.
Other study staff must use the authorized membership callables.

Study deletion is authorized by Firestore Rules. After deletion, `onTestDelete`
recursively deletes the top-level `answers/{answersDocId}` document referenced by
the deleted study snapshot, including answer subcollections. It also removes
the deleted study's membership pointers from the owner, collaborators and
role-map members using the Admin SDK, before recursively cleaning up nested
study documents. Studies without an answer reference still receive the other
cleanup steps. This cleanup is idempotent and retried on failure.

The existing client-side deletion cleanup is retained, with idempotent cleanup
in the trigger as a safety net.

Superadmin user details query the `participants` collection group by user ID
or stored/normalized email instead of reading every study's participants.
Collection-group reads require superadmin access; ordinary study-scoped reads
are unchanged. Deploy the participant collection-group indexes in
`firestore.indexes.json` and the updated rules before using this lookup.
Email-only invitations are looked up using the account's stored, trimmed and
lowercase email forms. Legacy invitations with a different spelling of the
same email need normalization to be discovered by this indexed lookup.

Deploy in stages to avoid breaking either client path:

1. Deploy the updated `onTestDelete` function.
2. Deploy the participant collection-group indexes and superadmin read grant,
   retaining the currently deployed user-write rules in this intermediate
   rules deployment. Wait until the indexes are ready.
3. Deploy the client with the membership marker and indexed participant lookup.
4. Deploy the final scoped user-write rules. Older clients must reload to send
   the marker. The write protection takes effect only after this final stage.

---

_Last updated: February 2026_
