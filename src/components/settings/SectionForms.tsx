"use client";

import { useCallback, useState } from "react";
import { IngredientPicker, type IngredientOption } from "@/components/settings/IngredientPicker";
import { Button } from "@/components/ui/Button";
import { ChipToggle, SlotGrid, Stepper, Toggle } from "@/components/ui/Controls";
import { SelectField, TextField } from "@/components/ui/Field";
import { ALLERGENS } from "@/engine/catalog/allergens";
import { CAKE_TYPES } from "@/engine/catalog/cake-types";
import { dur } from "@/engine/format";
import { plannedPortions } from "@/engine/slots";
import { fr } from "@/i18n/fr";
import type {
  DietSettings,
  EquipmentSettings,
  MenuSettingsForm,
  SessionSettings,
  ShoppingSettings,
} from "@/lib/settings";
import { DIETS, SESSION_LEVELS } from "@/lib/settings-options";
import { saveSettings } from "@/server/actions/settings";
import { ApplyPrompt, SaveStatus, useAutosave } from "./Autosave";
import { Card } from "@/components/ui/Card";

const t = fr.settings;

function Panel({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <Card padding="cozy" className="flex flex-col gap-4">
      <div>
        <h2 className="t-2">{title}</h2>
        {hint && <p className="text-sm text-muted">{hint}</p>}
      </div>
      {children}
    </Card>
  );
}

export function DietForm({
  initial,
  ingredients,
}: {
  initial: DietSettings;
  ingredients: IngredientOption[];
}) {
  const save = useCallback((v: DietSettings) => saveSettings("diet", v), []);
  const { value: v, update, status, pendingWeek, dismissPending } = useAutosave(initial, save);
  const s = fr.onboarding.steps.diet;
  return (
    <>
      <Panel title={t.sections.diet}>
        <SelectField
          id="diet"
          label={s.diet}
          value={v.diet}
          onChange={(e) => update((d) => ({ ...d, diet: e.target.value as DietSettings["diet"] }))}
        >
          {DIETS.map((k) => (
            <option key={k} value={k}>
              {fr.diets[k]}
            </option>
          ))}
        </SelectField>
        <fieldset className="flex flex-col gap-2">
          <legend className="field-label mb-2">{s.allergens}</legend>
          <div className="flex flex-wrap gap-2">
            {(Object.entries(ALLERGENS) as [DietSettings["allergens"][number], string][]).map(
              ([key, label]) => (
                <ChipToggle
                  key={key}
                  pressed={v.allergens.includes(key)}
                  onToggle={() =>
                    update((d) => ({
                      ...d,
                      allergens: d.allergens.includes(key)
                        ? d.allergens.filter((a) => a !== key)
                        : [...d.allergens, key],
                    }))
                  }
                >
                  {label}
                </ChipToggle>
              ),
            )}
          </div>
        </fieldset>
        <IngredientPicker
          label={s.refused}
          options={ingredients}
          selected={v.refused}
          onChange={(refused) => update((d) => ({ ...d, refused }))}
        />
      </Panel>
      <Panel title={t.diet.objectives}>
        <Stepper
          label={t.diet.minVeg}
          value={v.minVeg}
          min={0}
          max={5}
          onChange={(minVeg) => update((d) => ({ ...d, minVeg }))}
        />
        <Stepper
          label={t.diet.minProtein}
          value={v.minProtein}
          min={0}
          max={60}
          step={5}
          format={t.diet.grams}
          onChange={(minProtein) => update((d) => ({ ...d, minProtein }))}
        />
      </Panel>
      {pendingWeek && <ApplyPrompt start={pendingWeek} onDone={dismissPending} />}
      <SaveStatus status={status} />
    </>
  );
}

/**
 * Budget moyen par semaine (curseur) et son équivalent estimé par portion, recalculé avec les repas à prévoir,
 * les soirs légers et le congélateur. `portions` : portions par défaut de chaque créneau de la semaine (« 3-dinner »).
 */
function BudgetSlider({
  value,
  menu,
  portions,
  onChange,
}: {
  value: number;
  menu: Pick<MenuSettingsForm, "light" | "bankUse" | "skip">;
  portions: Record<string, number>;
  onChange: (eur: number) => void;
}) {
  const m = t.menu;
  const planned = plannedPortions((d, meal) => portions[`${d}-${meal}`] ?? 0, menu);
  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-2">
        <span className="t-label">
          {m.budget}&nbsp;: <output className="mono">{m.budgetValue(value)}</output>
        </span>
        <input
          type="range"
          min={0}
          max={BUDGET_MAX}
          step={5}
          value={Math.min(value, BUDGET_MAX)}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-valuetext={m.budgetValue(value)}
          className="h-11 w-full accent-violet"
        />
      </label>
      <p className="text-sm text-muted" aria-live="polite" data-testid="budget-portion">
        {value > 0 && planned > 0 ? m.budgetPortion(value / planned, planned) : m.budgetOff}
      </p>
    </div>
  );
}

/** Haut du curseur de budget, en euros par semaine. */
const BUDGET_MAX = 300;

export function MenuForm({ initial, portions }: { initial: MenuSettingsForm; portions: Record<string, number> }) {
  const save = useCallback((v: MenuSettingsForm) => saveSettings("menu", v), []);
  const { value: v, update, status, pendingWeek, dismissPending } = useAutosave(initial, save);
  const m = t.menu;
  const slot = (d: number, meal: "lunch" | "dinner") => `${d}-${meal}`;
  return (
    <>
      <Panel title={m.proteins}>
        {(Object.keys(m.protein) as (keyof typeof m.protein)[]).map((p) => (
          <Stepper
            key={p}
            label={m.protein[p]}
            value={v.proteinCaps[p]}
            min={0}
            max={5}
            onChange={(n) => update((d) => ({ ...d, proteinCaps: { ...d.proteinCaps, [p]: n } }))}
          />
        ))}
      </Panel>
      <Panel title={t.sections.menu}>
        <Stepper
          label={m.pasta}
          value={v.pasta}
          min={1}
          max={2}
          onChange={(pasta) => update((d) => ({ ...d, pasta }))}
        />
        <Stepper
          label={m.ovenMax}
          value={v.ovenMax}
          min={0}
          max={5}
          onChange={(ovenMax) => update((d) => ({ ...d, ovenMax }))}
        />
        <Stepper
          label={m.light}
          value={v.light}
          min={0}
          max={4}
          onChange={(light) => update((d) => ({ ...d, light }))}
        />
        <p className="-mt-3 text-sm text-muted">{m.lightHint}</p>
        <Stepper
          label={m.world}
          value={v.world}
          min={0}
          max={3}
          onChange={(world) => update((d) => ({ ...d, world }))}
        />
        <SelectField
          id="comfort"
          label={m.comfort}
          value={String(v.comfort)}
          onChange={(e) =>
            update((d) => ({ ...d, comfort: Number(e.target.value) as MenuSettingsForm["comfort"] }))
          }
        >
          {(["0", "0.5", "1", "2"] as const).map((k) => (
            <option key={k} value={k}>
              {m.comfortOptions[k]}
            </option>
          ))}
        </SelectField>
        <Stepper
          label={m.bankUse}
          value={v.bankUse}
          min={0}
          max={4}
          onChange={(bankUse) => update((d) => ({ ...d, bankUse }))}
        />
        <Stepper
          label={m.noRepeat}
          value={v.noRepeatWeeks}
          min={2}
          max={6}
          format={m.weeks}
          onChange={(noRepeatWeeks) => update((d) => ({ ...d, noRepeatWeeks }))}
        />
      </Panel>
      <Panel title={m.budgetTitle} hint={m.budgetHint}>
        <BudgetSlider
          value={v.budget}
          menu={v}
          portions={portions}
          onChange={(budget) => update((d) => ({ ...d, budget }))}
        />
      </Panel>
      <Panel title={m.grid} hint={m.gridHint}>
        <SlotGrid
          days={v.weekendBatch ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5]}
          dayLabels={fr.daysShort}
          mealLabels={fr.meals}
          isOn={(d, meal) => !v.skip.includes(slot(d, meal))}
          onToggle={(d, meal) =>
            update((x) => {
              const k = slot(d, meal);
              return { ...x, skip: x.skip.includes(k) ? x.skip.filter((y) => y !== k) : [...x.skip, k] };
            })
          }
          label={(d, meal, on) =>
            `${fr.days[d - 1]} ${fr.meals[meal].toLowerCase()} : ${on ? "prévu" : "rien de prévu"}`
          }
        />
        <Toggle
          label={m.weekendBatch}
          hint={m.weekendBatchHint}
          checked={v.weekendBatch}
          onChange={(weekendBatch) => update((d) => ({ ...d, weekendBatch }))}
        />
        {!v.weekendBatch && (
          <Toggle
            label={m.weekend}
            checked={v.weekend}
            onChange={(weekend) => update((d) => ({ ...d, weekend }))}
          />
        )}
      </Panel>
      <Panel title={m.cake}>
        <Toggle
          label={m.cake}
          checked={v.cake.enabled}
          onChange={(enabled) => update((d) => ({ ...d, cake: { ...d.cake, enabled } }))}
        />
        {v.cake.enabled && (
          <>
            <SelectField
              id="cake-day"
              label={m.cakeDay}
              value={v.cake.day}
              onChange={(e) => update((d) => ({ ...d, cake: { ...d.cake, day: Number(e.target.value) } }))}
            >
              {fr.days.map((label, i) => (
                <option key={label} value={i + 1}>
                  {label}
                </option>
              ))}
            </SelectField>
            <fieldset className="flex flex-wrap gap-2">
              <legend className="field-label mb-2">{m.cakeTypes}</legend>
              {CAKE_TYPES.map((type) => (
                <ChipToggle
                  key={type}
                  pressed={v.cake.types.includes(type)}
                  onToggle={() =>
                    update((d) => {
                      const types = d.cake.types.includes(type)
                        ? d.cake.types.filter((x) => x !== type)
                        : [...d.cake.types, type];
                      return types.length ? { ...d, cake: { ...d.cake, types } } : d;
                    })
                  }
                >
                  {m.cakeTypeLabels[type]}
                </ChipToggle>
              ))}
            </fieldset>
          </>
        )}
      </Panel>
      {pendingWeek && <ApplyPrompt start={pendingWeek} onDone={dismissPending} />}
      <SaveStatus status={status} />
    </>
  );
}

export function SessionForm({
  initial,
  equipment,
}: {
  initial: SessionSettings;
  equipment: EquipmentSettings;
}) {
  const saveSession = useCallback((v: SessionSettings) => saveSettings("session", v), []);
  const saveEquipment = useCallback((v: EquipmentSettings) => saveSettings("equipment", v), []);
  const session = useAutosave(initial, saveSession);
  const eq = useAutosave(equipment, saveEquipment);
  const v = session.value;
  const e = eq.value;
  const s = fr.onboarding.steps.rhythm;
  return (
    <>
      <Panel title={t.session.when}>
        <div className="flex flex-wrap gap-3">
          <SelectField
            id="session-day"
            label={s.sessionDay}
            className="flex-1"
            value={v.day}
            onChange={(ev) => session.update((d) => ({ ...d, day: Number(ev.target.value) }))}
          >
            {[0, 1, 2, 3, 4, 5, 6].map((d) => (
              <option key={d} value={d}>
                {fr.days[(d + 6) % 7]}
              </option>
            ))}
          </SelectField>
          <TextField
            id="session-time"
            type="time"
            label={s.sessionTime}
            className="flex-1"
            value={v.time}
            onChange={(ev) => session.update((d) => ({ ...d, time: ev.target.value }))}
          />
        </div>
        <Stepper
          label={s.sessionMax}
          value={v.maxMinutes}
          min={60}
          max={360}
          step={30}
          format={dur}
          onChange={(maxMinutes) => session.update((d) => ({ ...d, maxMinutes }))}
        />
        <SelectField
          id="session-level"
          label={t.session.level}
          value={v.level}
          onChange={(ev) =>
            session.update((d) => ({ ...d, level: ev.target.value as SessionSettings["level"] }))
          }
        >
          {SESSION_LEVELS.map((l) => (
            <option key={l} value={l}>
              {t.session.levels[l]}
            </option>
          ))}
        </SelectField>
      </Panel>
      <Panel title={t.session.alerts}>
        <Toggle
          label={t.session.sound}
          checked={v.sound}
          onChange={(sound) => session.update((d) => ({ ...d, sound }))}
        />
        <Toggle
          label={t.session.vibration}
          checked={v.vibration}
          onChange={(vibration) => session.update((d) => ({ ...d, vibration }))}
        />
      </Panel>
      <Panel title={t.session.equipment}>
        <Stepper
          label={fr.equipment.ovenRacks}
          value={e.ovenRacks}
          min={0}
          max={4}
          onChange={(ovenRacks) => eq.update((d) => ({ ...d, ovenRacks }))}
        />
        <Stepper
          label={fr.equipment.burners}
          value={e.burners}
          min={1}
          max={6}
          onChange={(burners) => eq.update((d) => ({ ...d, burners }))}
        />
        {(
          ["airfryer", "microwave", "standMixer", "blender", "mixer", "pressureCooker", "freezer"] as const
        ).map((k) => (
          <Toggle
            key={k}
            label={fr.equipment[k]}
            checked={e[k]}
            onChange={(on) => eq.update((d) => ({ ...d, [k]: on }))}
          />
        ))}
      </Panel>
      <SaveStatus status={session.status.kind !== "idle" ? session.status : eq.status} />
    </>
  );
}

export function ShoppingForm({
  initial,
  baseIngredients,
}: {
  initial: ShoppingSettings;
  baseIngredients: IngredientOption[];
}) {
  const save = useCallback((v: ShoppingSettings) => saveSettings("shopping", v), []);
  const { value: v, update, status } = useAutosave(initial, save);
  const [item, setItem] = useState("");
  const s = t.shopping;
  return (
    <>
      <Panel title={s.recurring} hint={s.recurringHint}>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const name = item.trim();
            if (name && !v.recurring.includes(name))
              update((d) => ({ ...d, recurring: [...d.recurring, name] }));
            setItem("");
          }}
        >
          <TextField
            id="recurring"
            label={s.recurring}
            className="flex-1"
            placeholder={s.recurringPlaceholder}
            value={item}
            maxLength={60}
            onChange={(e) => setItem(e.target.value)}
          />
          <Button type="submit" variant="outline" className="self-end">
            {s.recurringAdd}
          </Button>
        </form>
        <ul className="flex flex-wrap gap-2">
          {v.recurring.map((r) => (
            <li key={r}>
              <button
                type="button"
                aria-label={s.remove(r)}
                className="chiptg"
                onClick={() => update((d) => ({ ...d, recurring: d.recurring.filter((x) => x !== r) }))}
              >
                {r} ×
              </button>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title={s.base} hint={s.baseHint}>
        <div className="flex flex-wrap gap-2">
          {baseIngredients.map((b) => (
            <ChipToggle
              key={b.key}
              pressed={v.baseChecks.includes(b.key)}
              onToggle={() =>
                update((d) => ({
                  ...d,
                  baseChecks: d.baseChecks.includes(b.key)
                    ? d.baseChecks.filter((x) => x !== b.key)
                    : [...d.baseChecks, b.key],
                }))
              }
            >
              {b.label}
            </ChipToggle>
          ))}
        </div>
      </Panel>
      <SaveStatus status={status} />
    </>
  );
}
