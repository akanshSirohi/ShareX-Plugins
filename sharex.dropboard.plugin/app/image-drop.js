export const maxImageSize = 5 * 1024 * 1024;
export const imageTypes = "image/png,image/jpeg,image/webp,image/gif";

export function validImageData(value) {
  return typeof value === "string" &&
    value.length <= 32 + 4 * Math.ceil(maxImageSize / 3) &&
    /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+=*$/.test(value);
}

export function readImage(file) {
  if (!imageTypes.split(",").includes(file.type)) {
    throw new Error("Choose a PNG, JPEG, WebP, or GIF image.");
  }
  if (file.size > maxImageSize) throw new Error("Choose an image up to 5 MiB.");

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    const fail = () => reject(new Error("Could not open this image."));
    reader.onerror = fail;
    reader.onload = () => {
      if (!validImageData(reader.result)) {
        fail();
        return;
      }
      const preview = new Image();
      preview.onerror = fail;
      preview.onload = () => resolve({
        id: Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
          byte.toString(16).padStart(2, "0")).join(""),
        name: file.name.slice(0, 160) || "Image",
        file,
        data: reader.result,
      });
      preview.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
