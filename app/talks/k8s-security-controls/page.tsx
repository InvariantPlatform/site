import type { Metadata } from "next";
import { Deck } from "../../components/deck/Slides";
import DeckControls from "../../components/deck/DeckControls";
import Recording from "../../components/deck/Recording";
import { slides, talk } from "@/content/talks/k8s-security-controls";

const path = `/talks/${talk.slug}/`;

export const metadata: Metadata = {
  title: `${talk.title}: ${talk.subtitle}`,
  description: talk.description,
  alternates: { canonical: path },
  openGraph: { type: "article", url: path, title: `${talk.title}: ${talk.subtitle}`, description: talk.description },
};

export default function Page() {
  return (
    <div className="deck" data-deck data-mode="read">
      <DeckControls count={slides.length} />
      <Recording
        id={talk.recording.youtube}
        title={talk.recording.title}
        event={talk.recording.event}
        date={talk.recording.date}
        minutes={talk.recording.minutes}
      />
      <Deck slides={slides} />
    </div>
  );
}
