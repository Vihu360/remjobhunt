/** A brand's ad, as GET /api/ads lists it. */
export interface Ad {
  id: string;
  name: string;
  description: string;
  /** Where a click goes. Null when the brand gave no website. */
  link: string | null;
  /** Changes when the ad is edited. */
  version: number;
}

/** An ad someone paid for, as their account lists it. */
export interface MyAd extends Ad {
  state: "live" | "ended" | "removed" | "refunded";
  until: string | null;
}

export interface AdSpace {
  /** The ads live now, oldest first. */
  ads: Ad[];
  slots: number;
  /** US dollars for one, paid once. */
  price: number;
  /** How many days that keeps an ad up. */
  days: number;
  /** False until the Dodo Payments keys are set on the API. */
  ready: boolean;
}

export const adImage = (ad: Ad) => `/api/ads/${ad.id}/image?v=${ad.version}`;
export const domain = (link: string) => new URL(link).hostname.replace(/^www\./, "");

/**
 * A picked image, scaled to fit 256 pixels, as a data: address. Drawing it again also leaves out
 * anything else in the file, such as where a photo was taken.
 */
export async function smallImage(file: File): Promise<string> {
  const picture = await createImageBitmap(file);
  const scale = Math.min(1, 256 / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  canvas.getContext("2d")!.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  // Browsers that can't write WebP make a PNG instead.
  return canvas.toDataURL("image/webp", 0.9);
}
