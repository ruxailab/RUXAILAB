import { FirebaseFunctionsController } from '@/app/plugins/firebase/FirebaseFunctionsService'
import { getMetadata, listAll, ref as storageRef } from 'firebase/storage'
import { storage } from '@/app/plugins/firebase'

async function getFolderSize(folderReference) {
  const contents = await listAll(folderReference)
  const metadata = await Promise.all(
    contents.items.map((item) => getMetadata(item)),
  )
  const nestedSizes = await Promise.all(
    contents.prefixes.map((prefix) => getFolderSize(prefix)),
  )
  const sizes = metadata.map((file) => Number(file.size))
  if (sizes.some((size) => !Number.isFinite(size) || size < 0)) {
    throw new Error('Invalid storage file size')
  }
  return [...sizes, ...nestedSizes].reduce((total, size) => total + size, 0)
}

export async function getStudyStorageSize(studyId) {
  if (
    typeof studyId !== 'string' ||
    !studyId ||
    studyId.includes('/') ||
    ['.', '..'].includes(studyId)
  ) {
    throw new Error('Invalid study storage ID')
  }
  return getFolderSize(storageRef(storage, `tests/${studyId}`))
}

export async function deleteStudyStorageFile(studyId, path) {
  const response = await FirebaseFunctionsController.callHttpsCallableFunction(
    'deleteStudyStorageFile',
    { studyId, path },
  )
  return response.data
}
