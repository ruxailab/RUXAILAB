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
Other study staff must use the authorized membership callables; they cannot
directly change another user's `myTests` or `myAnswers`.

Study deletion is authorized by Firestore Rules. After deletion, `onTestDelete`
recursively deletes the top-level `answers/{answersDocId}` document referenced by
the deleted study snapshot, including answer subcollections. It also removes
the deleted study's membership pointers from the owner, collaborators and
role-map members using the Admin SDK, before recursively cleaning up nested
study documents. Studies without an answer reference still receive the other
cleanup steps. This cleanup is idempotent and retried on failure.

Deploy the updated `onTestDelete` function first, then the client, then the
restricted Firestore Rules. The protection takes effect only after the rules
are deployed. Older clients must reload to use server-side deletion cleanup.

---

_Last updated: February 2026_
