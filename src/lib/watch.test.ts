import { rankWatch, watchAvg, youtubeThumb, type WatchItem } from './watch'

const ID = 'dQw4w9WgXcQ'
const thumb = `https://i.ytimg.com/vi/${ID}/hqdefault.jpg`

it('youtubeThumb reads the video id from every common YouTube link', () => {
  expect(youtubeThumb(`https://www.youtube.com/watch?v=${ID}`)).toBe(thumb)
  expect(youtubeThumb(`https://youtu.be/${ID}`)).toBe(thumb)
  expect(youtubeThumb(`https://youtu.be/${ID}?si=abc`)).toBe(thumb)
  expect(youtubeThumb(`https://youtube.com/shorts/${ID}`)).toBe(thumb)
  expect(youtubeThumb(`https://m.youtube.com/watch?v=${ID}&t=3`)).toBe(thumb)
  expect(youtubeThumb(`https://www.youtube.com/watch?feature=share&v=${ID}`)).toBe(thumb)
})

it('youtubeThumb is null for anything that is not a YouTube video', () => {
  expect(youtubeThumb('https://www.netflix.com/title/80057281')).toBeNull()
  expect(youtubeThumb('https://notyoutube.com/watch?v=dQw4w9WgXcQ')).toBeNull()
  expect(youtubeThumb('https://www.youtube.com/@channel')).toBeNull()
  expect(youtubeThumb('https://www.youtube.com/watch?v=short')).toBeNull()
  expect(youtubeThumb('not a link')).toBeNull()
})

const item = (id: string, createdAt: string, votes: string[], watchedAt: string | null = null): WatchItem =>
  ({ id, title: id, kind: 'movie', url: null, createdBy: 'a', createdAt, watchedAt, votes, ratings: [] })

it('rankWatch orders unwatched items by votes, the older first on a tie, and leaves watched ones out', () => {
  const list = [item('b', '2026-12-02', ['x']), item('a', '2026-12-01', ['x', 'y']), item('c', '2026-12-01', ['y']), item('seen', '2026-11-01', ['x', 'y', 'z'], '2026-12-01')]
  expect(rankWatch(list).map(i => i.id)).toEqual(['a', 'c', 'b'])
})

it('watchAvg is the mean of the ratings to one decimal', () => {
  expect(watchAvg([])).toBeNull()
  expect(watchAvg([{ memberId: 'a', stars: 5 }, { memberId: 'b', stars: 2 }])).toBe(3.5)
})
