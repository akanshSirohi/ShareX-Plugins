import { FileText, Sheet, Presentation, Workflow } from 'lucide-react';

export function Tile({ children, tone }) {
  return <span className={'tile ' + tone}>{children}</span>;
}

export default function OfficeArtwork() {
  return <div className="artwork" aria-hidden="true">
    <div className="art-grid" />
    <div className="art-orbit orbit-one" /><div className="art-orbit orbit-two" />
    <i className="art-cross cross-one">+</i><i className="art-cross cross-two">+</i><i className="art-cross cross-three">+</i>
    <div className="art-paper art-sheet">
      <Tile tone="green"><Sheet /></Tile>
      <div className="mini-table"><b /><b /><b /><b /><b /><b /><b /><b /><b /><b /><b /><b /></div>
    </div>
    <div className="art-paper art-slides">
      <Tile tone="orange"><Presentation /></Tile>
      <div className="mini-slide"><i /><span /><b /></div>
    </div>
    <div className="art-paper art-doc">
      <Tile tone="blue"><FileText /></Tile>
      <div className="mini-title" /><div className="mini-lines"><i /><i /><i /></div>
      <div className="mini-chart"><i /><i /><i /><i /><i /></div>
      <div className="mini-lines end-lines"><i /><i /></div>
    </div>
    <div className="art-paper art-diagram">
      <Tile tone="violet"><Workflow /></Tile>
      <div className="mini-flow"><i /><i /><i /><b /><b /></div>
    </div>
  </div>;
}
