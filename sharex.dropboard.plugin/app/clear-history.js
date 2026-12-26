export async function clearStoredDrops({ sdk, database }, rows, isActive) {
  const ids = [...new Set(rows.map((drop) => drop?.id))];
  if (ids.some((id) => typeof id !== "string" || !/^[a-f0-9]{32}$/.test(id))) {
    throw new Error("History contains an invalid drop ID.");
  }
  const images = new Map(rows.filter((drop) => drop.kind === "image")
    .map((drop) => [drop.id, drop.fileId]));

  for (const [id, fileId] of images) {
    if (!isActive()) return;
    try {
      if (fileId) await sdk.deleteFile(fileId);
      else await sdk.deleteJSONFile(id);
    } catch (error) {
      if (error.code !== "NOT_FOUND") throw error;
    }
  }

  // Delete by snapshot ID so a drop sent while cleanup runs can remain in Activity.
  for (let index = 0; index < ids.length; index += 128) {
    if (!isActive()) return;
    const batch = ids.slice(index, index + 128).map((id) => "'" + id + "'").join(",");
    const result = await new Promise((resolve) =>
      database.delete("drops", `$[?(@.id in [${batch}])]`, resolve));
    if (result.status !== "success") throw new Error("Could not delete drop records.");
  }
}
