import React, { useState } from 'react';
import GanttChart from './GanttChart.jsx';
import TaskDependencyManager from './TaskDependencyManager.jsx';
import SubtaskList from './SubtaskList.jsx';
import MilestoneTimeline from './MilestoneTimeline.jsx';
import SprintBoard from './SprintBoard.jsx';
import BacklogBoard from './BacklogBoard.jsx';
import RecurringTaskManager from './RecurringTaskManager.jsx';
import ProjectTemplateGallery from './ProjectTemplateGallery.jsx';

const TABS = [
  'gantt',
  'dependencies',
  'subtasks',
  'milestones',
  'sprints',
  'backlog',
  'recurring',
  'templates',
];

export default function AdvancedProjectSuite({
  tasks = [],
  dependencies = [],
  subtasks = [],
  milestones = [],
  sprints = [],
  backlogItems = [],
  recurringRules = [],
  templates = [],
  handlers = {},
}) {
  const [activeTab, setActiveTab] = useState('gantt');

  return (
    <div className="apm-suite">
      <div className="apm-tabs">
        {TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            className={activeTab === tab ? 'active' : ''}
            onClick={() => setActiveTab(tab)}
          >
            {tab}
          </button>
        ))}
      </div>

      <div className="apm-panel">
        {activeTab === 'gantt' && (
          <GanttChart tasks={tasks} onUpdateDates={handlers.onUpdateDates} />
        )}
        {activeTab === 'dependencies' && (
          <TaskDependencyManager
            tasks={tasks}
            dependencies={dependencies}
            onAddDependency={handlers.onAddDependency}
            onRemoveDependency={handlers.onRemoveDependency}
          />
        )}
        {activeTab === 'subtasks' && (
          <SubtaskList
            subtasks={subtasks}
            onAddSubtask={handlers.onAddSubtask}
            onToggleSubtask={handlers.onToggleSubtask}
            onDeleteSubtask={handlers.onDeleteSubtask}
          />
        )}
        {activeTab === 'milestones' && (
          <MilestoneTimeline
            milestones={milestones}
            onAddMilestone={handlers.onAddMilestone}
            onUpdateMilestone={handlers.onUpdateMilestone}
            onDeleteMilestone={handlers.onDeleteMilestone}
          />
        )}
        {activeTab === 'sprints' && (
          <SprintBoard
            sprints={sprints}
            onCreateSprint={handlers.onCreateSprint}
            onUpdateSprintStatus={handlers.onUpdateSprintStatus}
          />
        )}
        {activeTab === 'backlog' && (
          <BacklogBoard
            items={backlogItems}
            onAddItem={handlers.onAddBacklogItem}
            onUpdateItem={handlers.onUpdateBacklogItem}
            onDeleteItem={handlers.onDeleteBacklogItem}
          />
        )}
        {activeTab === 'recurring' && (
          <RecurringTaskManager
            rules={recurringRules}
            onAddRule={handlers.onAddRecurringRule}
            onTriggerRule={handlers.onTriggerRecurringRule}
            onToggleRule={handlers.onToggleRecurringRule}
            onDeleteRule={handlers.onDeleteRecurringRule}
          />
        )}
        {activeTab === 'templates' && (
          <ProjectTemplateGallery
            templates={templates}
            onCreateTemplate={handlers.onCreateTemplate}
            onUseTemplate={handlers.onUseTemplate}
            onDeleteTemplate={handlers.onDeleteTemplate}
          />
        )}
      </div>
    </div>
  );
}
