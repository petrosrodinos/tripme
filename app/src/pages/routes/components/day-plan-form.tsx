import type { FC } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Sparkles } from "lucide-react";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Overline } from "@/components/ui/overline";
import { CategoryFilterChip } from "@/components/places/category-chip";
import { DayPlanPaceFormOptions } from "@/config/constants/dropdowns/routes/day-plan-pace-form.options";
import { DayPlanEndFormOptions } from "@/config/constants/dropdowns/routes/day-plan-end-form.options";
import { DayPlanDurationFormOptions, DayPlanLengthFormOptions, PlanLengthModes, type PlanLengthMode } from "@/config/constants/dropdowns/routes/day-plan-duration-form.options";
import { DAY_PLAN_LIMITS, type PlanEndMode, type Pace } from "@/features/day-plans/interfaces/day-plans.interfaces";
import { ROUTE_LIMITS } from "@/features/routes/interfaces/routes.interfaces";
import { SIGHT_CATEGORIES, type LatLng } from "@/features/places/interfaces/places.interfaces";
import type { TravelMode } from "@/features/users/interfaces/users.interfaces";
import type { RouteEndpoint } from "@/stores/active-route";
import { DayPlanFormSchema, type DayPlanFormValues } from "../validation-schemas/routes.schema";
import { planSpanMinutes, toLocalDateValue } from "../utils/route.utils";
import { PlaceSearchField } from "./place-suggestions";
import { ModeSegmented } from "./mode-segmented";
import { formatMinutes } from "@/lib/format";

interface DayPlanFormProps {
    defaultValues: DayPlanFormValues;
    lang: string;
    near: LatLng | null;
    /** Planning from a list: start / categories still apply, candidates come from the list. */
    listName?: string | null;
    disabled?: boolean;
    onSubmit: (values: DayPlanFormValues) => void;
}

const SwitchRow: FC<{ label: string; description?: string; checked: boolean; onChange: (v: boolean) => void; id: string }> = ({ label, description, checked, onChange, id }) => (
    <div className="flex min-h-12 items-center gap-3 border-b border-hairline-soft py-2">
        <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
            <span className="block text-base text-ink">{label}</span>
            {description && <span className="block caption text-muted-text">{description}</span>}
        </label>
        <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
);

const TIME_VALUE = /^([01]\d|2[0-3]):[0-5]\d$/;
const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const addHours = (t: string, h: number) => {
    const m = (toMinutes(TIME_VALUE.test(t) ? t : "09:00") + h * 60) % (24 * 60);
    return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

/** "Plan my day" form, prefilled from preferences (§3.9). */
export const DayPlanForm: FC<DayPlanFormProps> = ({ defaultValues, lang, near, listName, disabled, onSubmit }) => {
    const form = useForm<DayPlanFormValues>({ resolver: zodResolver(DayPlanFormSchema), defaultValues });
    const [lengthMode, startTime, endTime] = useWatch({ control: form.control, name: ["length_mode", "start_time", "end_time"] });
    const span = TIME_VALUE.test(startTime) && TIME_VALUE.test(endTime) ? planSpanMinutes(startTime, endTime) : null;
    const spanLabel = span != null ? `${formatMinutes(span)}${span + toMinutes(startTime) > 24 * 60 ? " · ends the next day" : ""}` : null;
    const endMode = form.watch("end_mode");
    const today = new Date();
    const maxDate = toLocalDateValue(new Date(today.getTime() + ROUTE_LIMITS.maxDepartureDaysAhead * 86_400_000));

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5" noValidate>
                {listName && (
                    <p className="rounded-[10px] bg-primary-soft px-3 py-2 text-sm text-ink">
                        Planning from your list <b className="font-semibold">{listName}</b>
                    </p>
                )}
                <FormField
                    control={form.control}
                    name="start"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Start</FormLabel>
                            <PlaceSearchField id="plan-start" value={field.value as RouteEndpoint | null} onChange={field.onChange} lang={lang} near={near} placeholder="Search a place" label="Start" allowCurrent />
                            <FormMessage />
                        </FormItem>
                    )}
                />
                <FormField
                    control={form.control}
                    name="end_mode"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>End</FormLabel>
                            <Segmented<PlanEndMode> size="sm" label="End" value={field.value} onChange={field.onChange} options={DayPlanEndFormOptions.map((o) => ({ value: o.id, label: o.label }))} />
                        </FormItem>
                    )}
                />
                {endMode === "place" && (
                    <FormField
                        control={form.control}
                        name="end"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel className="sr-only">End place</FormLabel>
                                <PlaceSearchField id="plan-end" value={field.value as RouteEndpoint | null} onChange={field.onChange} lang={lang} near={near} placeholder="e.g. your hotel" label="End place" allowCurrent />
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                )}

                <div className="grid grid-cols-2 gap-3">
                    <FormField
                        control={form.control}
                        name="date"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Date</FormLabel>
                                <FormControl>
                                    <input
                                        type="date"
                                        {...field}
                                        min={toLocalDateValue(today)}
                                        max={maxDate}
                                        className="h-11 w-full rounded-md border border-hairline bg-canvas px-3 text-base text-ink tabular-nums focus-visible:border-primary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/20"
                                    />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <FormField
                        control={form.control}
                        name="start_time"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Start time</FormLabel>
                                <FormControl>
                                    <input
                                        type="time"
                                        {...field}
                                        className="h-11 w-full rounded-md border border-hairline bg-canvas px-3 text-base text-ink tabular-nums focus-visible:border-primary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/20"
                                    />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                </div>
                <FormField
                    control={form.control}
                    name="length_mode"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Length</FormLabel>
                            <Segmented<PlanLengthMode>
                                size="sm"
                                label="Plan length"
                                value={field.value}
                                onChange={(v) => {
                                    field.onChange(v);
                                    if (v === PlanLengthModes.END_TIME && !form.getValues("end_time")) form.setValue("end_time", addHours(form.getValues("start_time"), form.getValues("duration_hours")));
                                }}
                                options={DayPlanLengthFormOptions.map((o) => ({ value: o.id, label: o.label }))}
                            />
                        </FormItem>
                    )}
                />
                {lengthMode === PlanLengthModes.END_TIME ? (
                    <FormField
                        key="end_time"
                        control={form.control}
                        name="end_time"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>End time</FormLabel>
                                <FormControl>
                                    <input
                                        type="time"
                                        {...field}
                                        className="h-11 w-full rounded-md border border-hairline bg-canvas px-3 text-base text-ink tabular-nums focus-visible:border-primary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/20"
                                    />
                                </FormControl>
                                {spanLabel && <p className="caption text-muted-text">{spanLabel}</p>}
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                ) : (
                <FormField
                    key="duration_hours"
                    control={form.control}
                    name="duration_hours"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Duration</FormLabel>
                            <Select value={String(field.value)} onValueChange={(v) => field.onChange(Number(v))}>
                                <FormControl>
                                    <SelectTrigger className="h-11 rounded-md border-hairline text-base">
                                        <SelectValue />
                                    </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                    {DayPlanDurationFormOptions.map((o) => (
                                        <SelectItem key={o.id} value={String(o.id)}>
                                            {o.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                )}
                <FormField
                    control={form.control}
                    name="mode"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Travel mode</FormLabel>
                            <ModeSegmented value={field.value as TravelMode} onChange={field.onChange} />
                        </FormItem>
                    )}
                />

                <FormField
                    control={form.control}
                    name="categories"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Interests</FormLabel>
                            <div className="flex flex-wrap gap-2">
                                {SIGHT_CATEGORIES.map((c) => {
                                    const on = field.value.includes(c);
                                    return <CategoryFilterChip key={c} category={c} selected={on} onToggle={() => field.onChange(on ? field.value.filter((x) => x !== c) : [...field.value, c])} />;
                                })}
                            </div>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                <FormField
                    control={form.control}
                    name="interests"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel className="sr-only">More about what you like</FormLabel>
                            <FormControl>
                                <Textarea {...field} maxLength={DAY_PLAN_LIMITS.interestsMax} placeholder="Anything specific? e.g. “Byzantine churches and good coffee”" rows={2} />
                            </FormControl>
                            <div className="flex justify-end caption text-muted-text tabular-nums">
                                {field.value.length}/{DAY_PLAN_LIMITS.interestsMax}
                            </div>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                <FormField
                    control={form.control}
                    name="pace"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Pace</FormLabel>
                            <Segmented<Pace> label="Pace" value={field.value} onChange={field.onChange} options={DayPlanPaceFormOptions.map((o) => ({ value: o.id, label: o.label }))} />
                            <p className="caption text-muted-text">{DayPlanPaceFormOptions.find((o) => o.id === field.value)?.description}</p>
                        </FormItem>
                    )}
                />

                <div>
                    <Overline>Breaks</Overline>
                    <FormField control={form.control} name="coffee_break" render={({ field }) => <SwitchRow id="plan-coffee" label="Coffee break" checked={field.value} onChange={field.onChange} />} />
                    <FormField control={form.control} name="lunch_break" render={({ field }) => <SwitchRow id="plan-lunch" label="Lunch break" checked={field.value} onChange={field.onChange} />} />
                </div>
                <div>
                    <Overline>Options</Overline>
                    <FormField control={form.control} name="free_only" render={({ field }) => <SwitchRow id="plan-free" label="Free entry only" checked={field.value} onChange={field.onChange} />} />
                    <FormField
                        control={form.control}
                        name="wheelchair_only"
                        render={({ field }) => <SwitchRow id="plan-wheelchair" label="Wheelchair-accessible only" checked={field.value} onChange={field.onChange} />}
                    />
                    <FormField
                        control={form.control}
                        name="prefer_indoor_if_rain"
                        render={({ field }) => <SwitchRow id="plan-indoor" label="Prefer indoor if it rains" description="Museums and churches during rainy hours" checked={field.value} onChange={field.onChange} />}
                    />
                </div>

                <Button type="submit" className="w-full" disabled={disabled}>
                    <Sparkles /> Plan my day
                </Button>
                <p className="caption text-center text-muted-text">Plans are AI-generated from real places nearby. Check times before you go.</p>
            </form>
        </Form>
    );
};
