/* eslint-disable react/prop-types */
import '../../testUtils/homePanelTestSetup';
import {readIntegrationPreferences} from '../../utils/integrationPreferences';
import * as settings from '../../utils/settingsStorage';
import {act, render, screen, waitFor} from '@testing-library/react';
import HomePanel from '../HomePanel';
import jellyfinService from '../../services/jellyfinService';
import {clearHomeContentCache, getHomeContentSessionKey, readHomeContentCache, rememberHomeFocus, writeHomeContentCache} from '../../utils/homeContentCache';
import {BREEZYFIN_USER_DATA_INVALIDATED_EVENT} from '../../constants/integrationEvents';

jest.mock('../../components/MediaRow', () => ({items = []}) => <div>{items.map(item => <span key={item.Id}>{item.Name}</span>)}</div>);

beforeEach(() => {
 clearHomeContentCache(); jest.clearAllMocks();
 readIntegrationPreferences.mockReturnValue({homeSource: 'builtin', watchlistEnabled: true});
 jest.spyOn(console, 'error').mockImplementation(() => {});
 for (const method of ['getRecentlyAdded', 'getResumeItems', 'getNextUp', 'getLatestMedia']) jellyfinService[method].mockResolvedValue([]);
 jellyfinService.getMyRequests.mockResolvedValue({items: []});
 jellyfinService.getLikesWatchlist.mockResolvedValue({items: []});
});
afterEach(() => {clearHomeContentCache(); jest.restoreAllMocks();});
const key = () => getHomeContentSessionKey(jellyfinService);

it('retries a failed initial load on the next Home visit and accepts valid empty results', async () => {
 jellyfinService.getResumeItems.mockRejectedValueOnce(new Error('offline'));
 jellyfinService.getRecentlyAdded.mockResolvedValue([{Id: 'available', Type: 'Movie', Name: 'Available despite row failure'}]);
 const view = render(<HomePanel isActive />);
 await waitFor(() => expect(console.error).toHaveBeenCalled());
 expect(readHomeContentCache(key(), 0)).toBeNull();
 expect(screen.getAllByText('Available despite row failure').length).toBeGreaterThan(0);
 view.unmount();
 render(<HomePanel isActive />);
 await waitFor(() => expect(readHomeContentCache(key(), 0)?.stale).toBe(false));
 expect(jellyfinService.getResumeItems).toHaveBeenCalledTimes(2);
 expect(jellyfinService.getResumeItems).toHaveBeenCalledWith(10, 0, {throwOnError: true});
});

it('retains successful content after a failed refresh and retries on return', async () => {
 const old = {recentlyAdded: [{Id: 'kept', Type: 'Movie'}]};
 writeHomeContentCache(key(), 0, old);
 const view = render(<HomePanel isActive />);
 jellyfinService.getResumeItems.mockRejectedValueOnce(new Error('offline'));
 act(() => window.dispatchEvent(new CustomEvent(BREEZYFIN_USER_DATA_INVALIDATED_EVENT)));
 await waitFor(() => expect(console.error).toHaveBeenCalled());
 expect(readHomeContentCache(key(), 0)).toMatchObject({stale: true, content: old});
 view.unmount();
 render(<HomePanel isActive />);
 await waitFor(() => expect(readHomeContentCache(key(), 0)?.stale).toBe(false));
 expect(jellyfinService.getResumeItems).toHaveBeenCalledTimes(2);
});

it('refreshes expired cached content after Back instead of resetting its freshness clock', async () => {
 writeHomeContentCache(key(), 0, {}, {loadedAt: Date.now() - 120001});
 render(<HomePanel isActive />);
 await waitFor(() => expect(jellyfinService.getResumeItems).toHaveBeenCalledTimes(1));
});

it('skips disabled rows, keeps the hero feed and refreshes re-enabled rows within cache lifetime', async () => {
 const homeRows = {recentlyAdded: false, nextUp: false, latestMovies: false, latestShows: false, myRequests: false};
 localStorage.setItem('breezyfinSettings', JSON.stringify({homeRows}));
 try {
  const view = render(<HomePanel isActive />);
  await waitFor(() => expect(readHomeContentCache(key(), 0)?.stale).toBe(false));
  expect(jellyfinService.getRecentlyAdded).toHaveBeenCalledTimes(1);
  expect(jellyfinService.getNextUp).not.toHaveBeenCalled();
  expect(jellyfinService.getLatestMedia).not.toHaveBeenCalled();
  expect(jellyfinService.getMyRequests).not.toHaveBeenCalled();
  view.unmount();
  const {unmount} = render(<HomePanel isActive />);
  expect(jellyfinService.getResumeItems).toHaveBeenCalledTimes(1);
  unmount();
  localStorage.removeItem('breezyfinSettings');
  render(<HomePanel isActive />);
  await waitFor(() => expect(jellyfinService.getNextUp).toHaveBeenCalledTimes(1));
 } finally {
  localStorage.removeItem('breezyfinSettings');
 }
});

it('waits for optional rows when hero candidates cannot appear in the disabled recent row', async () => {
 jest.spyOn(settings, 'readBreezyfinSettings').mockReturnValue({homeRows: {recentlyAdded: false}, showMediaBar: true});
 let resolveHero;
 jellyfinService.getRecentlyAdded.mockImplementationOnce(() => new Promise(resolve => {resolveHero = resolve;}));
 let finish;
 jellyfinService.getLikesWatchlist.mockImplementationOnce(() => new Promise(resolve => {finish = resolve;}));
 render(<HomePanel isActive />);
 await waitFor(() => expect(resolveHero).toBeDefined());
 await act(async () => resolveHero([{Id: 'episode', Type: 'Episode'}]));
 expect(screen.queryByText(/No content found/)).toBeNull();
 await act(async () => finish({items: [{Id: 'saved', Name: 'Saved', Type: 'Movie'}]}));
 expect(await screen.findByText('Saved')).toBeTruthy();
});

it('shows core rows before optional results and rejects a replaced generation', async () => {
 let finish;
 jellyfinService.getMyRequests.mockImplementationOnce(() => new Promise(resolve => {finish = resolve;}));
 jellyfinService.getResumeItems.mockResolvedValue([{Id: 'main', Type: 'Movie', Name: 'Ready'}]);
 const view = render(<HomePanel isActive />);
 await screen.findByText('Ready');
 expect(readHomeContentCache(key(), 0)).toBeNull();
 view.rerender(<HomePanel isActive resetToken={1} />);
 await waitFor(() => expect(readHomeContentCache(key(), 1)?.stale).toBe(false));
 await act(async () => finish({items: [{Id: 'late', Name: 'Late'}]}));
 expect(screen.queryByText('Late')).toBeNull();
});

it('ignores a stale provider failure rather than starting built-in requests', async () => {
 readIntegrationPreferences.mockReturnValue({homeSource: 'server'});
 let fail;
 jellyfinService.getBreezyfinHomeSections.mockImplementationOnce(() => new Promise(resolve => {fail = resolve;}))
  .mockResolvedValue({available: true, result: {items: []}});
 const view = render(<HomePanel isActive />);
 await waitFor(() => expect(fail).toBeDefined());
 view.rerender(<HomePanel isActive resetToken={1} />);
 await waitFor(() => expect(readHomeContentCache(key(), 1)?.content.serverHomeActive).toBe(true));
 await act(async () => fail({available: false}));
 expect(jellyfinService.getResumeItems).not.toHaveBeenCalled();
});

it('stages built-in rows only when no saved scroll position needs the full layout', async () => {
 const movie = name => [{Id: name, Name: name, Type: 'Movie'}];
 writeHomeContentCache(key(), 0, {
  continueWatching: movie('Continue'), nextUp: movie('Next'), recentlyAdded: movie('Recent')
 });
 const view = render(<HomePanel isActive />);
 expect(screen.getByText('Continue')).toBeTruthy();
 expect(screen.queryByText('Recent')).toBeNull();
 await screen.findByText('Recent');
 view.unmount();
 const {unmount} = render(<HomePanel isActive cachedState={{scrollTop: 500}} />);
 expect(screen.getByText('Recent')).toBeTruthy();
 unmount();
 const originalCSS = window.CSS;
 try {
  window.CSS = {escape: String};
  rememberHomeFocus('home-row-continueWatching');
  const {unmount: unmountFirst} = render(<HomePanel isActive />);
  expect(screen.getByText('Continue')).toBeTruthy();
  expect(screen.queryByText('Recent')).toBeNull();
  await screen.findByText('Recent');
  unmountFirst();
  rememberHomeFocus('home-row-more-recentlyAdded');
  const {rerender} = render(<HomePanel isActive />);
  expect(readHomeContentCache(key(), 0).focus).toBeNull();
  rerender(<HomePanel isActive />);
  expect(screen.getByText('Recent')).toBeTruthy();
 } finally {
  window.CSS = originalCSS;
 }
});
