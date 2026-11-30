export async function cleanupDeletedStudyMemberships({ studyId, study, users }) {
  const userIds = new Set([
    study?.testAdmin?.userDocId,
    ...(study?.cooperators || []).map((member) => member?.userDocId),
    ...Object.keys(study?.studyRoleMap || {}),
  ].filter((id) => typeof id === 'string' && id.length > 0 && !id.includes('/')))

  await Promise.all([...userIds].map((uid) => users.removeStudyReferences(uid, studyId)))
}
