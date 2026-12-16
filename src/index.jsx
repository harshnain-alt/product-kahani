import React from "react";
import { Composition, registerRoot } from "remotion";
import brand from "../brand.json";
import { Short } from "./Short.jsx";

const Root = () => (
  <Composition
    id="Short"
    component={Short}
    width={1080}
    height={1920}
    fps={30}
    durationInFrames={150}
    defaultProps={{ brand, scenes: [], total: 150 }}
    calculateMetadata={({ props }) => ({ durationInFrames: props.total })}
  />
);

registerRoot(Root);
