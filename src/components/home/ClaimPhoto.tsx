import Image from "next/image";
import { claimPhoto } from "@/lib/claim-photos";

type ClaimPhotoProps = { claimId: string; width: number; height: number };

/** What the customer sent with the claim. The words next to it already say what happened, so it has no text of its own. */
export function ClaimPhoto({ claimId, width, height }: ClaimPhotoProps) {
  const src = claimPhoto(claimId, width, height);
  return src && <Image className="claim-photo" src={src} alt="" width={width} height={height} unoptimized />;
}
