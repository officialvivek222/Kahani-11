import type * as React from "react";
import { getImageInfo } from "@/lib/images";

export function StudioPicture({
  src,
  alt,
  width,
  height,
  ...imgProps
}: React.ImgHTMLAttributes<HTMLImageElement> & { src: string; alt: string }) {
  const info = getImageInfo(src);
  const w = width ?? info.width;
  const h = height ?? info.height;

  if (info.webp) {
    return (
      <picture className="contents">
        <source srcSet={info.webp} type="image/webp" />
        <img src={info.fallback} alt={alt} width={w} height={h} {...imgProps} />
      </picture>
    );
  }

  return <img src={src} alt={alt} width={w} height={h} {...imgProps} />;
}
