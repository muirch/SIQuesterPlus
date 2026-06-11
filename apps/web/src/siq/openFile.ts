/**
 * Opening a `.siq`: the File System Access picker when available (so we keep a
 * handle for in-place Save), otherwise the caller falls back to a file input.
 */

interface OpenFilePickerWindow {
  showOpenFilePicker?: (options: {
    multiple?: boolean;
    types?: { description: string; accept: Record<string, string[]> }[];
  }) => Promise<FileSystemFileHandle[]>;
}

export interface OpenedFile {
  blob: Blob;
  handle: FileSystemFileHandle | null;
  name: string;
}

export function supportsOpenPicker(): boolean {
  return typeof (window as OpenFilePickerWindow).showOpenFilePicker === 'function';
}

/** Opens via the File System Access picker; returns null if the user cancels. */
export async function openWithPicker(): Promise<OpenedFile | null> {
  const picker = (window as OpenFilePickerWindow).showOpenFilePicker;
  if (picker === undefined) return null;

  try {
    const [handle] = await picker({
      multiple: false,
      types: [{ description: 'SIGame package', accept: { 'application/zip': ['.siq'] } }],
    });
    if (handle === undefined) return null;
    const file = await handle.getFile();
    return { blob: file, handle, name: file.name };
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return null;
    throw error;
  }
}
