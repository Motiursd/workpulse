import React, { useState } from 'react';

export default function CapacityPlanningPanel({
  plans = [],
  onCreatePlan,
  onUpsertMember,
  onDeletePlan,
}) {
  const [sprintName, setSprintName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [bufferPct, setBufferPct] = useState(15);
  const [memberUserId, setMemberUserId] = useState('');
  const [memberAvailable, setMemberAvailable] = useState(40);
  const [memberAssigned, setMemberAssigned] = useState(24);
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!sprintName.trim() || !startDate || !endDate || !onCreatePlan) return;
    setSubmitting(true);
    try {
      const created = await onCreatePlan({
        sprintName: sprintName.trim(),
        startDate,
        endDate,
        bufferPct: Number(bufferPct) || 0,
        members: [],
      });
      if (created?.id) setSelectedPlanId(created.id);
      setSprintName('');
      setStartDate('');
      setEndDate('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMemberSubmit = async (e) => {
    e.preventDefault();
    const targetPlanId = selectedPlanId || plans[0]?.id;
    if (!targetPlanId || !memberUserId.trim() || !onUpsertMember) return;
    await onUpsertMember(targetPlanId, {
      userId: memberUserId.trim(),
      availableHours: Number(memberAvailable) || 0,
      assignedHours: Number(memberAssigned) || 0,
    });
    setMemberUserId('');
  };

  return (
    <div className="atm-capacity-panel">
      <form className="atm-capacity-form" onSubmit={handleCreate}>
        <input
          type="text"
          value={sprintName}
          onChange={(e) => setSprintName(e.target.value)}
          placeholder="Sprint / cycle name"
        />
        <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        <input
          type="number"
          min="0"
          max="80"
          value={bufferPct}
          onChange={(e) => setBufferPct(e.target.value)}
          placeholder="Buffer %"
        />
        <button type="submit" disabled={submitting}>
          Create Plan
        </button>
      </form>

      {plans.length > 0 && (
        <form className="atm-capacity-member-form" onSubmit={handleMemberSubmit}>
          <select
            value={selectedPlanId || plans[0]?.id || ''}
            onChange={(e) => setSelectedPlanId(e.target.value)}
          >
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.sprintName ?? p.sprint_name}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={memberUserId}
            onChange={(e) => setMemberUserId(e.target.value)}
            placeholder="Member ID"
          />
          <input
            type="number"
            min="0"
            value={memberAvailable}
            onChange={(e) => setMemberAvailable(e.target.value)}
            placeholder="Available hrs"
          />
          <input
            type="number"
            min="0"
            value={memberAssigned}
            onChange={(e) => setMemberAssigned(e.target.value)}
            placeholder="Assigned hrs"
          />
          <button type="submit">Set Member Hours</button>
        </form>
      )}

      <div className="atm-capacity-list">
        {plans.map((plan) => {
          const id = plan.id ?? plan._id;
          const total = plan.totalCapacityHours ?? plan.total_capacity_hours ?? 0;
          const planned = plan.plannedHours ?? plan.planned_hours ?? 0;
          const safe = plan.safeCapacityHours ?? total;
          const util = plan.utilizationPct ?? 0;
          const overbooked = Boolean(plan.isOverbooked);

          return (
            <div key={id} className={`atm-capacity-card ${overbooked ? 'is-overbooked' : ''}`}>
              <div className="atm-card-head">
                <strong>{plan.sprintName ?? plan.sprint_name}</strong>
                <span>{util}%</span>
              </div>
              <div className="atm-meta">
                <span>
                  {plan.startDate ?? plan.start_date} → {plan.endDate ?? plan.end_date}
                </span>
                <span> · </span>
                <span>
                  Planned: {planned}h / Safe: {safe}h (Total: {total}h)
                </span>
              </div>
              {Array.isArray(plan.members) && plan.members.length > 0 && (
                <div className="atm-member-pills">
                  {plan.members.map((m) => (
                    <span key={m.userId}>
                      {m.userId}: {m.assignedHours}/{m.availableHours}h
                    </span>
                  ))}
                </div>
              )}
              {onDeletePlan && (
                <button type="button" onClick={() => onDeletePlan(id)}>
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
