"use client";

import { useRef, useState } from "react";
import { associationsFr } from "@/i18n/associations";
import { estimateAnnualAmount, SIM_FAMILIES, SIM_SHARE } from "@/lib/simulator";
import { recordPublicEvent } from "@/server/actions/public";
import { NumberTicker } from "@/components/ui/NumberTicker";
import { Card } from "@/components/ui/Card";

const t = associationsFr.simulator;
const euros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

// La phrase vit dans i18n avec son montant : on la coupe autour pour ne faire rouler que le nombre.
const [before, after] = t.result("|").split("|");

/** Simulateur de reversement : seul morceau interactif de la landing (le reste est statique). */
export function Simulator() {
  const [families, setFamilies] = useState<number>(SIM_FAMILIES.default);
  const [share, setShare] = useState<number>(SIM_SHARE.default);
  const tracked = useRef(false);
  const touch = () => {
    if (tracked.current) return;
    tracked.current = true;
    void recordPublicEvent("asso_simulator_used");
  };
  const amount = estimateAnnualAmount(families, share);
  return (
    <Card as="div" className="flex flex-col gap-6 min-[900px]:p-8">
      <div className="flex flex-col gap-6">
        <label className="flex flex-col gap-2">
          <span className="t-label">
            {t.families}&nbsp;: <span className="mono">{families}</span>
          </span>
          <input
            type="range"
            min={SIM_FAMILIES.min}
            max={SIM_FAMILIES.max}
            step={10}
            value={families}
            onChange={(e) => {
              touch();
              setFamilies(Number(e.target.value));
            }}
            className="h-11 w-full accent-violet"
          />
        </label>
        <label className="flex flex-col gap-2">
          <span className="t-label">
            {t.share}&nbsp;: <span className="mono">{share} %</span>
          </span>
          <input
            type="range"
            min={SIM_SHARE.min}
            max={SIM_SHARE.max}
            step={1}
            value={share}
            onChange={(e) => {
              touch();
              setShare(Number(e.target.value));
            }}
            className="h-11 w-full accent-violet"
          />
        </label>
      </div>
      <p className="card tone-banane t-2 !shadow-none" aria-live="polite" data-testid="simulator-result">
        {before}
        <strong>
          <NumberTicker value={euros.format(amount)} />
        </strong>
        {after}
      </p>
      <p className="t-small muted">{t.note}</p>
    </Card>
  );
}
