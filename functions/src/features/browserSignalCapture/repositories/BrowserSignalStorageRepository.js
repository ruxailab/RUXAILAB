/**
 * Storage access for browser-signal NDJSON artifacts.
 *
 * The only storage layer used by browser-signal read services; keeps the Admin
 * SDK out of `service/` per the feature architecture.
 */
export class BrowserSignalStorageRepository {
  /**
   * @param {{ bucket: Function }} storage
   */
  constructor(storage) {
    this.storage = storage
  }

  /**
   * Read a Storage object as UTF-8 text.
   *
   * @param {string} storagePath
   * @returns {Promise<string>}
   */
  async readText(storagePath) {
    if (!this.storage) return ''
    const [buffer] = await this.storage.bucket().file(storagePath).download()
    return buffer.toString('utf8')
  }
}
