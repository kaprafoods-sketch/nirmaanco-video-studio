import { Composition } from "remotion";
import { CartoonShort } from "./CartoonShort";
import type { Script } from "../lib/script";
import { getTheme } from "../lib/themes";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="CartoonShort"
        component={CartoonShort as unknown as React.ComponentType<Record<string, unknown>>}
        durationInFrames={900}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{
          script: {
            question: "Why do many Indian trains have a big X on the last coach?",
            answer: "X means all aboard, all safe!",
            beats: [
              { id: "opening", label: "Opening", from: 0, to: 3, text: "Your train is missing a coach. How would you know?" },
              { id: "build", label: "Build", from: 3, to: 8, text: "Bholu spots a big yellow X on the very last coach. Why is it there?" },
              { id: "reaction", label: "Reaction", from: 8, to: 11, text: "The guard smiles. Good eyes, Bholu!" },
              { id: "answer", label: "Answer", from: 11, to: 16, text: "The X marks the last coach. If it passes, the whole train is safe and complete." },
              { id: "end", label: "End", from: 16, to: 19, text: "Bholu grins. X means all aboard, all safe!" },
            ],
          } as Script,
          theme: getTheme("flat-2d")!,
          duration: 30,
        }}
        calculateMetadata={async ({ props }: { props: { duration?: number } }) => {
          const duration = props.duration ?? 30;
          return { durationInFrames: Math.round(duration * 30) };
        }}
      />
    </>
  );
};
