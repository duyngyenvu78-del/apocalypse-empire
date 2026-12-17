import { useEffect } from 'react';
import { BUILDING } from '@/core/balance';
import type { BuildingId } from '@/core/types';
import { STORY_CHOICES, survivalEvent } from '@/data/story';
import { survivorHouses } from '@/data/survivorHouses';
import { useActions, useGame } from '@/store/gameStore';

export function StoryEvents() {
  const game = useGame((g) => g);
  const actions = useActions();
  const story = game.storyEvents;

  useEffect(() => {
    if (story.pending) return;
    let next = game.day > story.daySeen ? `day:${game.day}` : '';
    if (!next) {
      next = Object.entries(game.buildings.levels).find(([id, level]) => (level ?? 0) > 0 && !story.seen.includes(`building:${id}`))?.[0] ?? '';
      if (next) next = `building:${next}`;
    }
    if (!next) {
      const id = Object.keys(game.houses).find((houseId) => !story.seen.includes(`neighbor:${houseId}`));
      if (id) next = `neighbor:${id}`;
    }
    if (next) actions.queueStoryEvent(next);
  }, [actions, game.buildings.levels, game.day, game.houses, story]);

  if (!story.pending) return null;
  const [kind, key] = story.pending.split(':', 2);
  const subject = kind === 'building'
    ? BUILDING[key as BuildingId]?.name
    : kind === 'neighbor'
      ? survivorHouses().find((house) => house.id === key)?.owner ?? 'Người hàng xóm'
      : '';
  const event = survivalEvent(story.pending, subject);
  if (!event) return null;

  return (
    <div className="story-event-backdrop" role="presentation">
      <section className="story-event" role="dialog" aria-modal="true" aria-labelledby="story-event-title">
        <div className="story-event-kicker">{event.chapter}</div>
        <h2 id="story-event-title">{event.title}</h2>
        <p>{event.body}</p>
        <div className="story-event-choices">
          {STORY_CHOICES.map((choice) => {
            const affordable = Object.entries(choice.cost).every(([resource, amount]) => game.resources[resource as keyof typeof game.resources] >= (amount ?? 0));
            return (
              <button key={choice.id} className="story-event-choice" disabled={!affordable} onClick={() => actions.resolveStoryEvent(event.id, choice.id)}>
                <b>{choice.label}</b>
                <span>{choice.consequence}</span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}