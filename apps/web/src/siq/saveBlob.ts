/**
 * Every save path goes through `saveBlob()` (architecture.md "runtime targets"):
 * the File System Access API when available (Chromium), a download fallback
 * everywhere else. A returned handle lets a later "Save" write back in place.
 */

export interface SaveResult {
  /** A handle to write back to next time, when the platform supports it. */
  handle: FileSystemFileHandle | null;
  /** The name the file was saved under. */
  name: string;
}

interface SaveFilePickerWindow {
  showSaveFilePicker?: (options: {
    suggestedName?: string;
    types?: { description: string; accept: Record<string, string[]> }[];
  }) => Promise<FileSystemFileHandle>;
}

const SIQ_PICKER_TYPES = [
  { description: 'SIGame package', accept: { 'application/zip': ['.siq'] } },
];

export function supportsFileSystemAccess(): boolean {
  return typeof (window as SaveFilePickerWindow).showSaveFilePicker === 'function';
}

/** Writes `blob` to an existing handle (in-place "Save"). */
export async function writeToHandle(handle: FileSystemFileHandle, blob: Blob): Promise<void> {
  const writable = await handle.createWritable();
  await writable.write(blob);
  await writable.close();
}

/**
 * Saves `blob` under `suggestedName`. Prefers the File System Access picker so
 * the user keeps a handle; otherwise triggers a browser download.
 */
export async function saveBlob(blob: Blob, suggestedName: string): Promise<SaveResult | null> {
  const picker = (window as SaveFilePickerWindow).showSaveFilePicker;

  if (picker !== undefined) {
    try {
      const handle = await picker({ suggestedName, types: SIQ_PICKER_TYPES });
      await writeToHandle(handle, blob);
      return { handle, name: handle.name };
    } catch (error) {
      // the user dismissing the picker is not an error
      if (error instanceof DOMException && error.name === 'AbortError') {
        return null;
      }
      throw error;
    }
  }

  downloadBlob(blob, suggestedName);
  return { handle: null, name: suggestedName };
}

function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  // revoke after the click has been processed
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 0);
}
