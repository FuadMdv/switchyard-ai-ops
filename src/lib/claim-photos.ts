// Photos from Unsplash, linked and not copied, as its license asks. They stand in for the ones a customer sends.

const PHOTOS: Record<string, string> = {
  "PB-4401": "1608193851971-96c2a1f2896c",
  "PB-4402": "1784932328948-84764ab7924e",
  "PB-4403": "1789684290015-1231896d5549",
  "PB-4404": "1583359123682-1fdfed233e96",
  "PB-4405": "1590874685161-45b6b1bb9560",
  "PB-4406": "1625056104287-f4eec32ed9c1",
  "PB-4407": "1789683037479-44602dbee028",
  "PB-4408": "1616330780491-7f0dfe66ff6f",
  "PB-4409": "1626806819282-2c1dc01a5e0c",
  "PB-4410": "1591014827159-2e158ceac55d",
  "PB-4411": "1561286623-690f30130de4",
  "PB-4412": "1737739973200-61c2ae4d1272",
  "PB-4413": "1699908989489-b3550fe6d693",
  "PB-4414": "1589693917696-43990dfe191b",
  "PB-4415": "1646009445351-b8192e095f3a",
  "PB-4416": "1755114203680-d39d95efa82c",
  "PB-4417": "1674829763557-19283dbde6e5",
};

/** The photo of the damage, cut to the shape it is shown in. */
export function claimPhoto(claimId: string, width: number, height: number): string | null {
  const id = PHOTOS[claimId];
  return id ? `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${width * 2}&h=${height * 2}&q=75` : null;
}
