export async function looksBinary(file: Blob): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, 8000).arrayBuffer());
  return head.includes(0);
}
