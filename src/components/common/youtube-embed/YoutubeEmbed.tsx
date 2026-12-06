import React from "react";

import { useDynamicTranslation } from "../../../hooks/UseTranslation";
import "./YoutubeEmbed.css";

interface YoutubeEmbedProps {
  embedId: string;
  titleKey: string;
  /** Plays from youtube-nocookie.com (no YouTube cookies until the video plays); the signed-in how-to uses it. */
  noCookie?: boolean;
  /** Called when the player fails to load. */
  onError?: () => void;
}

export const YoutubeEmbed: React.FC<YoutubeEmbedProps> = ({ embedId, titleKey, noCookie = false, onError }) => (
  <div className="video-responsive">
    <iframe
      // width="100%"
      // height="100%"
      src={`https://${noCookie ? "www.youtube-nocookie.com" : "www.youtube.com"}/embed/${encodeURIComponent(embedId)}`}
      frameBorder="0"
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
      allowFullScreen
      title={useDynamicTranslation().t(titleKey)}
      onError={onError}
    />
  </div>
);
