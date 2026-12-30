import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "スラング式カントン語音れん",
    short_name: "音れん",
    description:
      "広東語（粵語・廣東話）の発音を粵拼とスラング式カタカナで引ける辞書。",
    lang: "ja",
    start_url: "/",
    display: "standalone",
    background_color: "#0f1210",
    theme_color: "#0f1210",
    icons: [
      {
        src: "/icon.png",
        sizes: "180x180",
        type: "image/png",
      },
      {
        src: "/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  };
}
