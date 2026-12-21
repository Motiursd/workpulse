import React, { useMemo, useState } from 'react';

export default function AvailabilityCalendarPanel({
  entries = [],
  onAddAvailability,
  onDeleteAvailability,
}) {
  const [userId, setUserId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [availabilityType, setAvailabilityType] = useState('pto');
  const [hoursPerDay, setHoursPerDay] = useState(0);
  const [note, setNote] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');

  const visibleEntries = useMemo(() => {
    if (typeFilter === 'all') return entries;
    return entries.filter(
      (e) => String(e.availabilityType ?? e.availability_type ?? 'available') === typeFilter
    );
  }, [entries, typeFilter]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!userId.trim() || !startDate || !endDate || !onAddAvailability) return;
    await onAddAvailability({
      userId: userId.trim(),
      startDate,
      endDate,
      availabilityType,
      hoursPerDay: Number(hoursPerDay) || 0,
      note: note.trim(),
    });
    setStartDate('');
    setEndDate('');
    setNote('');
  };

  return (
    <div className="atm-availability-panel">
      <form className="atm-availability-form" onSubmit={handleSubmit}>
        <input
          type="text"
          value={userId}
          onChange={(e) => setUserId(e.target.value)}
          placeholder="Member ID"
        />
        <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        <select
          value={availabilityType}
          onChange={(e) => setAvailabilityType(e.target.value)}
        >
          <option value="available">available</option>
          <option value="partial">partial</option>
          <option value="pto">pto</option>
          <option value="out_of_office">out_of_office</option>
          <option value="holiday">holiday</option>
        </select>
        <input
          type="number"
          min="0"
          max="24"
          step="0.5"
          value={hoursPerDay}
          onChange={(e) => setHoursPerDay(e.target.value)}
          placeholder="Hrs/day"
        />
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Note (optional)"
        />
        <button type="submit">Add Slot</button>
      </form>

      <div className="atm-availability-toolbar">
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
          <option value="all">all</option>
          <option value="available">available</option>
          <option value="partial">partial</option>
          <option value="pto">pto</option>
          <option value="out_of_office">out_of_office</option>
          <option value="holiday">holiday</option>
        </select>
      </div>

      <div className="atm-availability-list">
        {visibleEntries.map((item) => {
          const id = item.id ?? item._id;
          const type = item.availabilityType ?? item.availability_type ?? 'available';
          return (
            <div key={id} className={`atm-availability-card is-${type}`}>
              <div className="atm-card-head">
                <strong>{item.userId ?? item.user_id}</strong>
                <span>{type}</span>
              </div>
              <div className="atm-meta">
                <span>
                  {item.startDate ?? item.start_date} → {item.endDate ?? item.end_date}
                </span>
                <span> · </span>
                <span>{item.hoursPerDay ?? item.hours_per_day ?? 0}h/day</span>
              </div>
              {item.note && <div className="atm-note">{item.note}</div>}
              {onDeleteAvailability && (
                <button type="button" onClick={() => onDeleteAvailability(id)}>
                  Delete
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
