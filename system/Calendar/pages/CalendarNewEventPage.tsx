import React, { useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { IcNavForward, IcCalendarDays, IcCake, IcBookmark, IcTimer } from '../res/icons';
import { MaskIcon } from '../components/MaskIcon';
import { Toast } from '@/os/components/Toast';
import { CalendarActionSheet } from '../components/CalendarActionSheet';
import { useCalendarStore, selectSelectedDate } from '../state';
import { useShallow } from 'zustand/react/shallow';
import type { CalendarEventType } from '../types';
import { strings } from '../res/strings';
import { stringsEn } from '../res/strings.en';
import { useAppStrings } from '@/os/useAppStrings';
import { useCalendarGestures } from '../hooks/useCalendarGestures';
import { usePageState } from '@/os/hooks/usePageState';
import { calendarDrafts } from '../backend';
import { atTime, displayDate, midnight, timeText } from '../clock';
import { parseCalendarDraftRoute } from '@/app_tools/apps/calendar/draftRoute';
const calIcon = (name: string) => name ? `/@app-assets/Calendar/icons/${name}.svg` : '';

export const CalendarNewEventPage: React.FC = () => {
    const { back, go, bindBack } = useCalendarGestures();
    const { eventId } = useParams();
    const [searchParams] = useSearchParams();
    const selectedDate = useCalendarStore(selectSelectedDate);
    const { settings, createEvent, setSelectedDate, updateEvent, events } = useCalendarStore(
      useShallow(s => ({
        settings: s.settings,
        createEvent: s.createEvent,
        setSelectedDate: s.setSelectedDate,
        updateEvent: s.updateEvent,
        events: s.events,
      })),
    );
    const s = useAppStrings(strings, stringsEn);

    const TAB_CONFIG: { key: CalendarEventType; label: string; icon: React.ReactNode }[] = [
        { key: 'event', label: s.event_type_event, icon: <IcCalendarDays size={22} /> },
        { key: 'birthday', label: s.event_type_birthday, icon: <IcCake size={22} /> },
        { key: 'anniversary', label: s.event_type_anniversary, icon: <IcBookmark size={22} /> },
        { key: 'countdown', label: s.event_type_countdown, icon: <IcTimer size={22} /> },
    ];

    const existing = useMemo(() => (eventId ? events.find(e => e.id === eventId) : undefined), [eventId, events]);
    const editing = !!eventId && !!existing;
    const searchKey = searchParams.toString();
    const toolDraft = useMemo(
      () => parseCalendarDraftRoute(new URLSearchParams(searchKey)),
      [searchKey],
    );

    const scope = eventId ? ['events', eventId] : ['new'];
    const initial = existing ?? toolDraft;
    const initialStart = initial?.startTs ?? midnight(selectedDate) + 30 * 60000;
    const initialEnd = initial?.endTs ?? initialStart + 60 * 60000;
    const reminder = settings.defaultReminder;
    const defaultMinutes = reminder === '1_day_before' ? 1440 : parseInt(reminder, 10);
    const { useDraftField } = calendarDrafts;
    const [eventType, setEventType] = useDraftField<CalendarEventType>(scope, 'eventType', existing?.type ?? 'event');
    const [title, setTitle] = useDraftField(scope, 'title', initial?.title ?? '');
    const [notes, setNotes] = useDraftField(scope, 'notes', initial?.description ?? '');
    const [location, setLocation] = useDraftField(scope, 'location', existing?.location ?? '');
    const [isAllDay, setIsAllDay] = useDraftField(scope, 'isAllDay', initial?.allDay ?? false);
    const [isAlarm, setIsAlarm] = useDraftField(scope, 'isAlarm', existing?.alarmEnabled ?? false);
    const [reminderMinutesBefore, setReminderMinutesBefore] = useDraftField<number | null>(
        scope, 'reminderMinutesBefore', existing ? existing.reminderMinutesBefore ?? null : defaultMinutes);
    const [reminderSheetOpen, setReminderSheetOpen] = usePageState('reminderSheetOpen', false);
    const [startTs, setStartTs] = useDraftField(scope, 'startTs', initialStart);
    const [endTs, setEndTs] = useDraftField(scope, 'endTs', initialEnd);
    const [startTimeInput, setStartTimeInput] = useDraftField(scope, 'startTimeInput', timeText(initialStart));
    const [endTimeInput, setEndTimeInput] = useDraftField(scope, 'endTimeInput', timeText(initialEnd));
    const [toast, setToast] = useState<{ visible: boolean; message: string }>({ visible: false, message: '' });

    const showToast = (message: string) => {
        setToast({ visible: true, message });
        window.setTimeout(() => setToast({ visible: false, message: '' }), 1200);
    };

    const parseTimeInput = (v: string): { hour: number; minute: number } | null => {
        const str = String(v || '').trim();
        const m = str.match(/^(\d{1,2})\s*:\s*(\d{1,2})$/) ?? str.match(/^(\d{1,2})(\d{2})$/);
        if (!m) return null;
        const h = Number(m[1]);
        const mi = Number(m[2]);
        if (!Number.isFinite(h) || !Number.isFinite(mi)) return null;
        if (h < 0 || h > 23) return null;
        if (mi < 0 || mi > 59) return null;
        return { hour: h, minute: mi };
    };

    const setRange = (start: number, end: number) => {
        setStartTs(start);
        setEndTs(end);
        setStartTimeInput(timeText(start));
        setEndTimeInput(timeText(end));
    };

    const toggleAllDay = (enabled: boolean) => {
        setIsAllDay(enabled);
        const day = displayDate(startTs);
        if (enabled) setRange(midnight(day), midnight(day, 1));
        else if (!initial?.allDay) setRange(initialStart, initialEnd);
        else setRange(atTime(day, 9, 0), atTime(day, 10, 0));
    };

    const formatCN = (ts: number) => {
        const d = displayDate(ts);
        const week = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()];
        const hh = String(d.getHours()).padStart(2, '0');
        const mm = String(d.getMinutes()).padStart(2, '0');
        return { date: `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日${week}`, time: `${hh}:${mm}` };
    };

    const startText = formatCN(startTs);
    const endText = formatCN(endTs);

    // Parse partial text only on blur or save. A restored half-entered time must stay editable.
    const resolveRange = () => {
        if (isAllDay) return [startTs, endTs] as const;
        const start = parseTimeInput(startTimeInput);
        const end = parseTimeInput(endTimeInput);
        if (!start || !end) {
            showToast(!start ? s.toast_invalid_start_time : s.toast_invalid_end_time);
            return;
        }
        const st = startTimeInput === timeText(startTs) ? startTs : atTime(displayDate(startTs), start.hour, start.minute);
        const et = endTimeInput === timeText(endTs) ? st + (endTs - startTs) : atTime(displayDate(endTs), end.hour, end.minute);
        if (et <= st) {
            showToast(s.toast_invalid_end_time);
            return;
        }
        return [st, et] as const;
    };
    const applyTimeInput = (e: React.FocusEvent<HTMLInputElement>) => {
        // Do not rewrite the other input as it receives focus and selects its text.
        if (e.relatedTarget instanceof HTMLInputElement &&
            ['startTimeInput', 'endTimeInput'].includes(e.relatedTarget.dataset.action ?? '')) return;
        const range = resolveRange();
        if (range) setRange(...range);
    };

    const reminderLabel = useMemo(() => {
        if (reminderMinutesBefore === null) return s.remind_none;
        if (reminderMinutesBefore === 0) return s.label_at_start;
        if (reminderMinutesBefore === 60) return s.remind_1_hour_before;
        if (reminderMinutesBefore === 24 * 60) return s.remind_1_day_before;
        return `${s.remind_before_prefix}${reminderMinutesBefore}${s.remind_before_suffix_min}`;
    }, [reminderMinutesBefore, s.remind_none, s.label_at_start, s.remind_1_hour_before, s.remind_1_day_before, s.remind_before_prefix, s.remind_before_suffix_min]);

    const handleSave = () => {
        const t = title.trim();
        if (!t) {
            showToast(s.validation_title_required);
            return;
        }
        const range = resolveRange();
        if (!range || (eventId && !existing)) return;
        const payload = {
            type: eventType,
            title: t,
            description: notes.trim(),
            location: location.trim(),
            allDay: isAllDay,
            startTs: range[0],
            endTs: range[1],
            reminderMinutesBefore,
            alarmEnabled: isAlarm,
            calendarAccount: existing?.calendarAccount ?? s.default_account,
            color: existing?.color ?? null,
        };

        calendarDrafts.commitDraft(scope, () => {
            if (eventId) updateEvent(eventId, payload);
            else createEvent(payload);
        });
        setSelectedDate(displayDate(range[0]));
        if (toolDraft) go('home.open');
        else back();
    };

    return (
        <div className="flex flex-col h-full bg-app-surface dark:bg-black overflow-hidden">
            <Toast message={toast.message} visible={toast.visible} />
            <CalendarActionSheet
                open={reminderSheetOpen}
                title={s.label_reminder}
                onClose={() => setReminderSheetOpen(false)}
                items={[
                    { id: 'none', title: s.remind_none, onClick: () => setReminderMinutesBefore(null) },
                    { id: '0', title: s.label_at_start, onClick: () => setReminderMinutesBefore(0) },
                    { id: '5', title: s.remind_5_min_before, onClick: () => setReminderMinutesBefore(5) },
                    { id: '15', title: s.remind_15_min_before, onClick: () => setReminderMinutesBefore(15) },
                    { id: '30', title: s.remind_30_min_before, onClick: () => setReminderMinutesBefore(30) },
                    { id: '60', title: s.remind_1_hour_before, onClick: () => setReminderMinutesBefore(60) },
                    { id: '1440', title: s.remind_1_day_before, onClick: () => setReminderMinutesBefore(24 * 60) },
                ]}
            />
            {/* Header: X  ...  ✓ */}
            <div className="flex items-center justify-between px-4 pt-10 pb-1 shrink-0">
                <button aria-label="取消编辑" {...bindBack()} className="p-2 text-black dark:text-white">
                    <span className="text-gray-700 dark:text-gray-200">
                        <MaskIcon src={calIcon('miuix_action_icon_immersion_close_light')} size={22} />
                    </span>
                </button>
                <button aria-label="保存日程" data-keep-keyboard="true" onPointerDown={e => e.preventDefault()} onClick={handleSave} className="p-2 text-black dark:text-white">
                    <span className="text-gray-700 dark:text-gray-200">
                        <MaskIcon src={calIcon('miuix_action_icon_immersion_done_light')} size={22} />
                    </span>
                </button>
            </div>

            {/* Scrollable body */}
            <div data-scroll-container="editor" className="flex-1 overflow-y-auto px-5">
                {/* Title */}
                <h1 className="text-3xl font-normal text-black dark:text-white mb-4">{editing ? s.edit_event : s.create_event}</h1>

                {/* Type tabs */}
                <div className="flex gap-6 mb-5">
                    {TAB_CONFIG.map(({ key, label, icon }) => {
                        const active = eventType === key;
                        return (
                            <button
                                key={key}
                                onClick={() => setEventType(key)}
                                className={`flex flex-col items-center gap-1 pb-1 ${active ? 'text-app-primary' : 'text-gray-400'}`}
                            >
                                {icon}
                                <span className="text-xs">{label}</span>
                            </button>
                        );
                    })}
                </div>

                {/* Title input */}
                <input
                    type="text"
                    data-action="title" value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={s.label_title}
                    className="w-full text-lg py-3 bg-transparent outline-none placeholder-gray-300 dark:placeholder-gray-600 text-black dark:text-white border-b border-gray-100 dark:border-gray-800"
                />

                {/* Form rows */}
                <div className="divide-y divide-gray-100 dark:divide-gray-800">
                    {/* All day */}
                    <Row label={s.label_all_day}>
                        <Toggle value={isAllDay} onChange={toggleAllDay} />
                    </Row>

                    {/* Start time */}
                    <Row label={s.label_start_time}>
                        <div className="flex items-center gap-3">
                            <div className="text-right">
                                <div className="text-sm text-app-text-muted">{startText.date}</div>
                            </div>
                            <input
                                data-action="startTimeInput" value={isAllDay ? s.label_all_day_value : startTimeInput}
                                onChange={(e) => setStartTimeInput(e.target.value)}
                                onBlur={applyTimeInput}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.currentTarget.blur();
                                    }
                                }}
                                disabled={isAllDay}
                                inputMode="numeric"
                                placeholder="09:00"
                                className="w-[88px] text-right text-lg bg-transparent outline-none text-black dark:text-white disabled:text-gray-400"
                            />
                        </div>
                    </Row>

                    {/* End time */}
                    <Row label={s.label_end_time}>
                        <div className="flex items-center gap-3">
                            <div className="text-right">
                                <div className="text-sm text-app-text-muted">{endText.date}</div>
                            </div>
                            <input
                                data-action="endTimeInput" value={isAllDay ? s.label_all_day_value : endTimeInput}
                                onChange={(e) => setEndTimeInput(e.target.value)}
                                onBlur={applyTimeInput}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.currentTarget.blur();
                                    }
                                }}
                                disabled={isAllDay}
                                inputMode="numeric"
                                placeholder="10:00"
                                className="w-[88px] text-right text-lg bg-transparent outline-none text-black dark:text-white disabled:text-gray-400"
                            />
                        </div>
                    </Row>

                    {/* Repeat */}
                    <Row label={s.label_repeat}>
                        <div className="flex items-center gap-1">
                            <span className="text-gray-400">{s.label_never}</span>
                            <IcNavForward size={18} className="text-gray-300" />
                        </div>
                    </Row>

                    {/* Reminder */}
                    <Row label={s.label_reminder}>
                        <button onClick={() => setReminderSheetOpen(true)} className="flex items-center gap-1">
                            <span className="text-gray-400">{reminderLabel}</span>
                            <IcNavForward size={18} className="text-gray-300" />
                        </button>
                    </Row>

                    {/* Alarm */}
                    <Row label={s.label_alarm}>
                        <Toggle value={isAlarm} onChange={setIsAlarm} />
                    </Row>
                </div>

                <input type="text" data-action="location" aria-label="地点" placeholder="地点"
                    value={location} onChange={e => setLocation(e.target.value)}
                    className="w-full text-lg py-3 bg-transparent outline-none text-black dark:text-white border-b border-gray-100 dark:border-gray-800" />

                {/* Notes */}
                <input
                    type="text"
                    data-action="notes" value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={s.label_notes}
                    className="w-full text-lg py-4 bg-transparent outline-none placeholder-gray-300 dark:placeholder-gray-600 text-black dark:text-white border-b border-gray-100 dark:border-gray-800"
                />

                {/* Calendar account */}
                <div className="flex items-center justify-between py-4">
                    <span className="text-lg text-black dark:text-white">{s.label_calendar_account}</span>
                    <div className="flex items-center gap-1">
                        <span className="text-gray-400">{existing?.calendarAccount ?? s.default_account}</span>
                        <IcNavForward size={18} className="text-gray-300" />
                    </div>
                </div>
            </div>
        </div>
    );
};

/* ---- Helpers ---- */

const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
    <div className="flex items-center justify-between py-4">
        <span className="text-lg text-black dark:text-white shrink-0">{label}</span>
        {children}
    </div>
);

const Toggle: React.FC<{ value: boolean; onChange: (v: boolean) => void }> = ({ value, onChange }) => (
    <div
        onClick={() => onChange(!value)}
        className={`w-12 h-7 rounded-full flex items-center px-0.5 cursor-pointer transition-colors ${value ? 'bg-app-primary' : 'bg-gray-200 dark:bg-gray-700'}`}
    >
        <div className={`w-6 h-6 bg-app-surface rounded-full shadow-sm transition-transform ${value ? 'translate-x-5' : 'translate-x-0'}`} />
    </div>
);
