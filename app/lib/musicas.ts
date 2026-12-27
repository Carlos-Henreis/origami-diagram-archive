import type { MusicTrack } from "../components/music/MusicCard";

// As músicas da página /music. O Short do /origami-cad sorteia uma desta lista.
export const tracks: MusicTrack[] = [
  {
    title: "Origami Ambient Loop",
    slug: "origami-ambient-loop",
    category: "Ambient",
    description:
      "Relaxing ambient loop with soft pads and gentle textures. Perfect for calm tutorials and focus.",
    duration: "00:15",
    bpm: "72",
    coverImage: "/audio/cover.png",
    audioMp3: "/audio/origami-ambient-loop.mp3",
    midi: "/audio/origami-ambient-loop.mid",
  },
  {
    title: "Origami Diagram Archive Theme",
    slug: "origami-diagram-archive-theme",
    category: "Theme",
    description:
      "The official theme of the Origami Diagram Archive. Clean, modern, and inspiring.",
    duration: "00:07",
    bpm: "80",
    coverImage: "/audio/cover.png",
    audioMp3: "/audio/origami-diagram-archive-theme.mp3",
    midi: "/audio/origami-diagram-archive-theme.mid",
  },
  {
    title: "Origami Fusion Loop",
    slug: "origami-fusion-loop",
    category: "Fusion",
    description:
      "Upbeat fusion loop with Japanese jazz influences. Ideal for energetic and creative sessions.",
    duration: "00:43",
    bpm: "72",
    coverImage: "/audio/cover.png",
    audioMp3: "/audio/origami-fusion-loop.mp3",
    midi: "/audio/origami-fusion-loop.mid",
  },
];
