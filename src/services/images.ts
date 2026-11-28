import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as Crypto from 'expo-crypto';
import { decode } from 'base64-arraybuffer';
import { client, check } from '../lib/supabase';
import { environment } from '../lib/env';
export interface PickedImage {
  uri: string;
  base64: string;
}
export async function pickFoodImage(camera: boolean): Promise<PickedImage | null> {
  if (camera) {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted)
      throw new Error('Allow camera access in your device settings to take a photo.');
  }
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [4, 3],
    quality: 1,
  };
  const result = camera
    ? await ImagePicker.launchCameraAsync(options)
    : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled) return null;
  const asset = result.assets[0];
  const context = ImageManipulator.manipulate(asset.uri);
  if (asset.width > asset.height && asset.width > 1200) context.resize({ width: 1200 });
  else if (asset.height > 1200) context.resize({ height: 1200 });
  const image = await context.renderAsync();
  try {
    const compressed = await image.saveAsync({
      format: SaveFormat.JPEG,
      compress: 0.72,
      base64: true,
    });
    if (!compressed.base64)
      throw new Error('Could not prepare the image. Please select another photo.');
    if (compressed.base64.length * 0.75 > 2 * 1024 * 1024)
      throw new Error('The photo is still too large. Please crop it and try again.');
    return { uri: compressed.uri, base64: compressed.base64 };
  } finally {
    image.release();
    context.release();
  }
}
export async function uploadFoodImage(
  householdId: string,
  image: PickedImage,
  onProgress: (value: number) => void,
): Promise<string> {
  const { data, error } = await client().auth.getSession();
  check({ error });
  if (!environment || !data.session) throw new Error('Sign in again before uploading a photo.');
  const config = environment;
  const path = `${householdId}/${Crypto.randomUUID()}.jpg`;
  const bytes = decode(image.base64);
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${config.url}/storage/v1/object/food-images/${path}`);
    xhr.setRequestHeader('Authorization', `Bearer ${data.session!.access_token}`);
    xhr.setRequestHeader('apikey', config.key);
    xhr.setRequestHeader('Content-Type', 'image/jpeg');
    xhr.setRequestHeader('cache-control', 'max-age=31536000');
    xhr.timeout = 60000;
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    xhr.onerror = () => reject(new Error('Photo upload failed. Check your connection.'));
    xhr.ontimeout = () => reject(new Error('Photo upload timed out. Try again.'));
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(1);
        resolve();
      } else
        reject(
          new Error(
            `Photo upload failed (${xhr.status}). Check the Storage migration and your household access.`,
          ),
        );
    };
    xhr.send(bytes);
  }).catch(async (error: unknown) => {
    // A timeout can occur after Storage has received the object. Clean up that path too.
    await discardUpload(householdId, path).catch(() => undefined);
    throw error;
  });
  return path;
}
export async function discardUpload(h: string, path: string) {
  const db = client();
  const result = await db.storage.from('food-images').remove([path]);
  if (result.error) check(await db.from('storage_cleanup_queue').insert({ household_id: h, path }));
}
