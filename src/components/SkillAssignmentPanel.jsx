import React, { useMemo, useState } from 'react';

export default function SkillAssignmentPanel({
  skills = [],
  assignments = [],
  onUpsertSkill,
  onAssignTask,
  onDeleteAssignment,
}) {
  const [skillUserId, setSkillUserId] = useState('');
  const [skillName, setSkillName] = useState('');
  const [proficiencyLevel, setProficiencyLevel] = useState(4);

  const [taskTitle, setTaskTitle] = useState('');
  const [requiredSkillsInput, setRequiredSkillsInput] = useState('react, node');
  const [assignedUserId, setAssignedUserId] = useState('');

  const recommendations = useMemo(() => {
    const reqList = requiredSkillsInput
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    const byUser = new Map();
    for (const s of skills) {
      const uid = s.userId ?? s.user_id;
      const name = String(s.skillName ?? s.skill_name ?? '').toLowerCase();
      const level = Number(s.proficiencyLevel ?? s.proficiency_level ?? 1);
      if (!uid || !name) continue;
      if (!byUser.has(uid)) byUser.set(uid, []);
      byUser.get(uid).push({ name, level });
    }

    return [...byUser.entries()]
      .map(([uid, userSkills]) => {
        const score =
          reqList.length === 0
            ? 100
            : Number(
                (
                  reqList.reduce((acc, reqName) => {
                    const found = userSkills.find((u) => u.name === reqName);
                    return acc + (found ? Math.min(1, found.level / 3) : 0);
                  }, 0) *
                  (100 / reqList.length)
                ).toFixed(1)
              );
        return { userId: uid, score };
      })
      .sort((a, b) => b.score - a.score);
  }, [skills, requiredSkillsInput]);

  const handleSkillSubmit = async (e) => {
    e.preventDefault();
    if (!skillUserId.trim() || !skillName.trim() || !onUpsertSkill) return;
    await onUpsertSkill({
      userId: skillUserId.trim(),
      skillName: skillName.trim().toLowerCase(),
      proficiencyLevel: Number(proficiencyLevel) || 3,
      verified: true,
    });
    setSkillName('');
  };

  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    const targetUser = assignedUserId.trim() || recommendations[0]?.userId || '';
    if (!taskTitle.trim() || !targetUser || !onAssignTask) return;
    const requiredSkills = requiredSkillsInput
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
      .map((name) => ({ skillName: name, minLevel: 3 }));

    await onAssignTask({
      taskTitle: taskTitle.trim(),
      requiredSkills,
      assignedUserId: targetUser,
    });
    setTaskTitle('');
  };

  return (
    <div className="atm-skills-panel">
      <form className="atm-skill-form" onSubmit={handleSkillSubmit}>
        <input
          type="text"
          value={skillUserId}
          onChange={(e) => setSkillUserId(e.target.value)}
          placeholder="Member ID"
        />
        <input
          type="text"
          value={skillName}
          onChange={(e) => setSkillName(e.target.value)}
          placeholder="Skill (e.g. react, sql)"
        />
        <select
          value={proficiencyLevel}
          onChange={(e) => setProficiencyLevel(e.target.value)}
        >
          <option value={1}>Lv 1</option>
          <option value={2}>Lv 2</option>
          <option value={3}>Lv 3</option>
          <option value={4}>Lv 4</option>
          <option value={5}>Lv 5</option>
        </select>
        <button type="submit">Save Skill</button>
      </form>

      <form className="atm-assign-form" onSubmit={handleAssignSubmit}>
        <input
          type="text"
          value={taskTitle}
          onChange={(e) => setTaskTitle(e.target.value)}
          placeholder="Task title"
        />
        <input
          type="text"
          value={requiredSkillsInput}
          onChange={(e) => setRequiredSkillsInput(e.target.value)}
          placeholder="Required skills (comma separated)"
        />
        <input
          type="text"
          value={assignedUserId}
          onChange={(e) => setAssignedUserId(e.target.value)}
          placeholder={
            recommendations[0]
              ? `Best match: ${recommendations[0].userId} (${recommendations[0].score}%)`
              : 'Assignee ID'
          }
        />
        <button type="submit">Assign Task</button>
      </form>

      {recommendations.length > 0 && (
        <div className="atm-recommendations">
          {recommendations.map((rec) => (
            <button
              key={rec.userId}
              type="button"
              onClick={() => setAssignedUserId(rec.userId)}
            >
              {rec.userId}: {rec.score}% match
            </button>
          ))}
        </div>
      )}

      <div className="atm-assignment-list">
        {assignments.map((item) => {
          const id = item.id ?? item._id;
          return (
            <div key={id} className="atm-assignment-row">
              <div>
                <strong>{item.taskTitle ?? item.task_title}</strong>
                <div className="atm-meta">
                  <span>{item.assignedUserId ?? item.assigned_user_id}</span>
                  <span> · </span>
                  <span>Match: {item.matchScore ?? item.match_score ?? 0}%</span>
                </div>
              </div>
              {onDeleteAssignment && (
                <button type="button" onClick={() => onDeleteAssignment(id)}>
                  Remove
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
