-- Nieuwe tips (december 2026), goedgekeurd door de founder. Bron: docs/tips/2026-12-nieuwe-tips.md.
-- Alleen gegevens, geen schemawijziging. Slaat tips over die (met dezelfde tekst) al bestaan.
insert into public.tips (content, category, source, status, language, category_tag, difficulty, context_tag, tip_type)
select v.content, 'partner', 'editorial', 'active', 'en', v.category_tag, v.difficulty, v.context_tag, 'daily'
from (values
  ('When she tells you about her day, ask one question about the part she talked about longest.', 'attentiveness', 1, 'general'),
  ('Next time she starts telling you something, put down what you are holding and turn towards her.', 'attentiveness', 1, 'general'),
  ('Repeat back one thing she told you today, in your own words. Check if you got it right.', 'attentiveness', 1, 'general'),
  ('Notice how she sounds today, not just what she says. If something seems off, ask gently.', 'attentiveness', 1, 'general'),
  ('Ask her about something she cares about that has nothing to do with you.', 'attentiveness', 1, 'general'),
  ('Pick one thing she mentioned in passing this week. Follow up on it without being reminded.', 'attentiveness', 2, 'general'),
  ('When she vents today, gently sense whether she wants your ideas or just someone who listens. Follow her lead.', 'attentiveness', 2, 'emotional_load'),
  ('Notice what makes her light up when she talks. Ask her more about that.', 'attentiveness', 2, 'general'),
  ('At a calm moment, gently ask what would make her feel more heard by you. Don''t explain yourself. Thank her and try it.', 'attentiveness', 3, 'weekend'),
  ('In your next disagreement, slow down. Gently put her point in your own words and ask if you understood it right. Then share yours.', 'attentiveness', 3, 'general'),
  ('Send her a message in the middle of a busy day: ''Thinking of you. No need to reply.''', 'gestures', 1, 'general'),
  ('Bring her something small she would never buy for herself.', 'gestures', 1, 'general'),
  ('Do one small practical thing for her today that she will only notice later.', 'gestures', 1, 'general'),
  ('Save the last piece of something you both like for her.', 'gestures', 1, 'general'),
  ('If she has a hard day ahead, send her a short message of support that morning.', 'gestures', 1, 'morning'),
  ('Pick a song that reminds you of a moment you shared. Send it with one line about that moment.', 'gestures', 2, 'general'),
  ('Recreate something from early in your relationship: a place, a meal, a song. Don''t announce it.', 'gestures', 2, 'weekend'),
  ('Offer to take care of one thing she has been dreading: a call, an appointment, a form. Only if she wants you to.', 'gestures', 2, 'emotional_load'),
  ('Plan a day around something she loves but rarely makes time for. Take care of all the logistics.', 'gestures', 3, 'weekend'),
  ('Keep a list of small things she mentions wanting. Surprise her with one when there is no occasion.', 'gestures', 3, 'milestone'),
  ('Before you see her today, take ten seconds to leave work behind. Arrive with your head, not just your body.', 'presence', 1, 'general'),
  ('Go for a short walk with her today. No destination, no phones.', 'presence', 1, 'general'),
  ('When you say goodbye or hello today, stop for a real moment: eye contact, a proper hug.', 'presence', 1, 'general'),
  ('Tonight, when she talks, don''t plan your answer. Just follow what she says.', 'presence', 1, 'general'),
  ('Turn off notifications for one evening. Notice how often you reach for your phone anyway.', 'presence', 1, 'general'),
  ('Suggest one phone-free hour together this week. Suggest it, don''t impose it.', 'presence', 2, 'weekend'),
  ('Do something together that needs both your hands: cooking, a puzzle, a game.', 'presence', 2, 'weekend'),
  ('Notice the moment you mentally check out when you are with her today. Come back.', 'presence', 2, 'general'),
  ('Spend an evening together without a plan. Follow whatever comes up.', 'presence', 3, 'weekend'),
  ('Ask her when she feels you are most there with her. Do more of that.', 'presence', 3, 'general'),
  ('Ask her what the best part of her week has been so far.', 'awareness', 1, 'general'),
  ('Ask her what she is looking forward to this month. Remember the answer.', 'awareness', 1, 'general'),
  ('If she has something big coming up, add it to your reminders for the day before.', 'awareness', 1, 'general'),
  ('Ask her how she is really doing, and give her time to answer.', 'awareness', 1, 'general'),
  ('Notice one thing she always takes care of without being asked. Ask if you can take it on.', 'awareness', 1, 'emotional_load'),
  ('Ask her about someone important in her life you know little about.', 'awareness', 2, 'general'),
  ('Ask her what is on her mind for the coming week. Offer to help with one thing.', 'awareness', 2, 'emotional_load'),
  ('Think about what has changed for her lately: work, health, family, friends. Ask her how she is with it.', 'awareness', 2, 'general'),
  ('Ask her what she would do with a completely free day. Then help make that day happen.', 'awareness', 3, 'weekend'),
  ('Ask her what she is quietly worried about. Listen. Don''t rush to reassure her.', 'awareness', 3, 'emotional_load'),
  ('Reply to her message before the others today.', 'priority', 1, 'general'),
  ('Before you make plans this week, check with her first.', 'priority', 1, 'general'),
  ('Ask her what would make this week a good one for her.', 'priority', 1, 'morning'),
  ('When she asks for a moment of your time today, give it to her right away.', 'priority', 1, 'general'),
  ('Schedule a walk or a call with her this week, the way you would schedule anything important.', 'priority', 1, 'general'),
  ('Look at your week. Move one thing so you can be fully there for her for an evening.', 'priority', 2, 'general'),
  ('Follow through on something small you promised her, before she has to remind you.', 'priority', 2, 'general'),
  ('Next time something optional competes with time with her, choose her.', 'priority', 2, 'general'),
  ('At a calm moment, gently ask where she sometimes feels she comes second in your life. Listen without defending yourself.', 'priority', 3, 'weekend'),
  ('Make one plan for the two of you for the coming month. Book it today.', 'priority', 3, 'milestone'),
  ('Tell her one thing she says or does that always makes you laugh.', 'appreciation', 1, 'general'),
  ('Tell her one thing you noticed she did well today.', 'appreciation', 1, 'general'),
  ('Compliment something she chose: her words, a decision, an idea. Not her looks.', 'appreciation', 1, 'general'),
  ('Send her a message about a memory with her that still makes you smile.', 'appreciation', 1, 'general'),
  ('When she helps you with something today, thank her right then. Not later.', 'appreciation', 1, 'general'),
  ('Tell her something you have learned from her. Be specific.', 'appreciation', 2, 'general'),
  ('Write down five things you appreciate about her. Share one each day this week.', 'appreciation', 2, 'general'),
  ('Thank her for something she did long ago that you never properly thanked her for.', 'appreciation', 2, 'general'),
  ('Tell her which of her qualities you wish you had yourself, and why.', 'appreciation', 3, 'weekend'),
  ('Write her a message about the person she is becoming, and what you admire in that.', 'appreciation', 3, 'weekend')
) as v(content, category_tag, difficulty, context_tag)
where not exists (select 1 from public.tips t where t.content = v.content);

-- Bestaande conflicttip voorzichtiger formuleren (opmerking founder 2026-12-11).
update public.tips
set content = 'At a calm moment, gently ask what she wishes you understood better about her life right now. Then listen without defending.'
where id = '177602ba-6b07-40f8-b42d-237d15c1c2af'
  and content = 'Ask her what she wishes you understood better about her life right now. Then listen without defending.';
