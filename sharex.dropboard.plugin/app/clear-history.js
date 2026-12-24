// ShareX SDK 1.2.1 can overwrite plugin JSON files. It has no unlink API.
export async function clearStoredDrops({ sdk, database }, rows, isActive) {
  const ids = [...new Set(rows.map((drop) => drop?.id))];
  if (ids.some((id) => typeof id !== "string" || !/^[a-f0-9]{32}$/.test(id))) {
    throw new Error("History contains an invalid drop ID.");
  }
  const images = new Set(rows.filter((drop) => drop.kind === "image").map((drop) => drop.id));

  for (const id of images) {
    if (!isActive()) return;
    const result = await new Promise((resolve) => sdk.createJSONFile(id, {}, resolve));
    if (result.result !== true) throw new Error("Could not erase an image.");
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
