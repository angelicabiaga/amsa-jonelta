
import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { api } from './api.js';
import logo from './assets/logo.jpg';

/* ============================================================
   ROOT APP
============================================================ */

const SESSION_KEY = 'amsaStudentId';
const SESSION_DATA_KEY = 'amsaSessionData';

function getSavedSession() {
  try {
    const saved = localStorage.getItem(SESSION_DATA_KEY);
    return saved ? JSON.parse(saved) : null;
  } catch {
    localStorage.removeItem(SESSION_DATA_KEY);
    return null;
  }
}

export default function App() {
  // Show the last saved dashboard immediately, like a normal website.
  const [session, setSession] = useState(getSavedSession);

  // Verify the saved Student ID quietly in the background.
  useEffect(() => {
    let isMounted = true;
    const savedStudentId = localStorage.getItem(SESSION_KEY);

    if (!savedStudentId) return () => { isMounted = false; };

    api.login(savedStudentId)
      .then((res) => {
        if (!isMounted) return;

        if (res?.success) {
          localStorage.setItem(SESSION_DATA_KEY, JSON.stringify(res));
          setSession(res);
        } else {
          localStorage.removeItem(SESSION_KEY);
          localStorage.removeItem(SESSION_DATA_KEY);
          setSession(null);
        }
      })
      .catch((err) => {
        // Keep the cached dashboard visible if the server is temporarily unavailable.
        console.error('AMSA Session Verification Error:', err);
      });

    return () => { isMounted = false; };
  }, []);

  function handleLogin(res, studentId) {
    localStorage.setItem(SESSION_KEY, studentId);
    localStorage.setItem(SESSION_DATA_KEY, JSON.stringify(res));
    setSession(res);
  }

  function handleLogout() {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(SESSION_DATA_KEY);
    setSession(null);
  }

  if (!session) {
    return <Login onLogin={handleLogin} />;
  }

  if (session.role === 'admin') {
    return (
      <AdminDashboard
        profile={session.profile}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <MemberDashboard
      session={session}
      onLogout={handleLogout}
    />
  );
}


/* ============================================================
   LOGIN
============================================================ */

function Login({ onLogin }) {
  const [amsaStudentId, setAmsaStudentId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();

    if (!amsaStudentId.trim()) {
      setError('Please enter your Student ID.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const res = await api.login(amsaStudentId.trim());

      if (res.success) {
        onLogin(res, amsaStudentId.trim());
      } else {
        setError(res.error || 'Student ID not found.');
      }
    } catch (err) {
      console.error('AMSA Login Error:', err);
      setError(err.message || 'Unable to connect to the AMSA server. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-card">

        <div className="auth-badge">
          <img
            src={logo}
            alt="AMSA Logo"
            className="auth-logo"
          />
        </div>

        <h1 className="auth-title">Point Tracker</h1>

        <p className="auth-subtitle">
          Enter your Student ID to see your standing.
        </p>

        <form onSubmit={submit} className="auth-form">

          <label htmlFor="amsaStudentId">
            Student ID
          </label>

          <input
            id="amsaStudentId"
            autoFocus
            placeholder="e.g. 25-0****"
            value={amsaStudentId}
            onChange={(e) => setAmsaStudentId(e.target.value)}
          />

          {error && (
            <div className="auth-error">
              {error}
            </div>
          )}

          <button type="submit" disabled={loading}>
            {loading ? 'Checking…' : 'Continue'}
          </button>

        </form>

        <p className="auth-footnote">
          Admins and members both sign in with their Student ID.
        </p>

      </div>
    </div>
  );
}


/* ============================================================
   SHARED SHELL
============================================================ */

function Shell({
  eyebrow,
  title,
  name,
  onLogout,
  children
}) {
  return (
    <div className="shell">

      <header className="shell-header">

        <div>
          <div className="shell-eyebrow">
            {eyebrow}
          </div>

          <h1 className="shell-title">
            {title}
          </h1>
        </div>

        <div className="shell-user">
          <span>{name}</span>

          <button
            className="btn-ghost"
            onClick={onLogout}
          >
            Sign out
          </button>
        </div>

      </header>

      <main className="shell-main">
        {children}
      </main>

    </div>
  );
}


/* ============================================================
   SHARED COMPONENTS
============================================================ */

function CommitteeTag({ committee }) {
  if (!committee) {
    return <span className="tag tag-empty">—</span>;
  }

  return (
    <span className="tag">
      {committee}
    </span>
  );
}


function StatusPill({ status }) {
  const cls =
    String(status).toLowerCase() === 'international'
      ? 'pill pill-intl'
      : 'pill pill-local';

  return (
    <span className={cls}>
      {status || '—'}
    </span>
  );
}


function RankBadge({ rank }) {
  if (rank > 3) {
    return (
      <span className="rank-plain">
        {rank}
      </span>
    );
  }

  return (
    <span className={`rank-medal rank-medal-${rank}`}>
      {rank}
    </span>
  );
}


function EmptyState({ message }) {
  return (
    <p className="muted">
      {message}
    </p>
  );
}


function LoadingState() {
  return (
    <p className="muted">
      Loading...
    </p>
  );
}


/* ============================================================
   MEMBER DASHBOARD
============================================================ */

function MemberDashboard({ session, onLogout }) {

  const { profile } = session;

  const [breakdown, setBreakdown] = useState(
    session.breakdown || []
  );

  const [total, setTotal] = useState(
    session.total || 0
  );

  const [events, setEvents] = useState([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('points');


  /* ----------------------------------------------------------
     LOAD STUDENT EVENTS
  ---------------------------------------------------------- */

  const loadEvents = useCallback(async (showLoading = false) => {

    if (showLoading) {
      setLoadingEvents(true);
    }

    try {

      const res = await api.getEvents(profile.AmsaStudentId);

      if (res.success) {

        const eventList = res.events || [];

        setEvents(eventList);

        const updatedBreakdown = eventList
          .filter(ev => Number(ev.points) > 0)
          .map(ev => ({
            label: ev.eventName,
            category: ev.category,
            points: Number(ev.points)
          }));

        setBreakdown(updatedBreakdown);

        setTotal(
          updatedBreakdown.reduce(
            (sum, item) => sum + item.points,
            0
          )
        );

        setError('');

      } else {
        setError(res.error || 'Unable to load your points.');
      }

    } catch (err) {

      setError('Unable to retrieve your spreadsheet data.');

    } finally {

      if (showLoading) {
        setLoadingEvents(false);
      }

    }

  }, [profile.AmsaStudentId]);


  /* ----------------------------------------------------------
     INITIAL LOAD + AUTOMATIC REFRESH
  ---------------------------------------------------------- */

  useEffect(() => {

    loadEvents(true);

    const interval = setInterval(() => {
      loadEvents(false);
    }, 5000);

    return () => clearInterval(interval);

  }, [loadEvents]);


  return (
    <Shell
      eyebrow="Member view"
      title="Your points"
      name={profile.name}
      onLogout={onLogout}
    >

      {/* STUDENT PROFILE */}

      <section className="profile-card">

        <div>

          <div className="profile-name">
            {profile.name}
          </div>

          <div className="profile-meta">

            <span>{profile.yearLevel}</span>

            <span className="dot">•</span>

            <span>{profile.AmsaStudentId}</span>

            <span className="dot">•</span>

            <StatusPill status={profile.status} />

            <span className="dot">•</span>

            <CommitteeTag committee={profile.committee} />

          </div>

        </div>

        <div className="profile-total">

          <div className="profile-total-number">
            {total}
          </div>

          <div className="profile-total-label">
            total points
          </div>

        </div>

      </section>


      {/* MEMBER NAVIGATION */}

      <nav className="tabbar">

        <button
          className={tab === 'points' ? 'tab active' : 'tab'}
          onClick={() => setTab('points')}
        >
          Point breakdown
        </button>

        <button
          className={tab === 'events' ? 'tab active' : 'tab'}
          onClick={() => setTab('events')}
        >
          Events
        </button>

      </nav>


      {/* POINT BREAKDOWN */}

      {tab === 'points' && (

        <section className="panel">

          <div className="panel-header-row">
            <h2 className="panel-title">
              Where your points come from
            </h2>
          </div>

          {loadingEvents ? (

            <LoadingState />

          ) : error ? (

            <div className="auth-error">
              {error}
            </div>

          ) : (

            <ul className="breakdown-list">

              {breakdown.map((item, index) => (

                <li
                  key={`${item.label}-${index}`}
                  className="breakdown-row"
                >

                  <div>

                    <div className="breakdown-label">
                      {item.label}
                    </div>

                    <div className="breakdown-category">
                      {item.category}
                    </div>

                  </div>

                  <div className="breakdown-points">
                    +{item.points}
                  </div>

                </li>

              ))}

              {breakdown.length === 0 && (
                <EmptyState message="No points have been recorded yet." />
              )}

            </ul>

          )}

        </section>

      )}


      {/* EVENT HISTORY */}

      {tab === 'events' && (

        <section className="panel">

          <div className="panel-header-row">

            <h2 className="panel-title">
              Event History
            </h2>

          </div>

          <p className="muted">
            View your event participation and recorded points.
          </p>

          {loadingEvents ? (

            <LoadingState />

          ) : error ? (

            <div className="auth-error">
              {error}
            </div>

          ) : (

            <div className="event-grid">

              {events.map((ev) => (

                <div
                  key={ev.eventId}
                  className="event-card"
                >

                  <div className="event-card-top">

                    <span className="tag tag-category">
                      {ev.category}
                    </span>

                    <span className="event-points">
                      +{ev.points} pts
                    </span>

                  </div>

                  <h3 className="event-name">
                    {ev.eventName}
                  </h3>

                  <p className="event-dates">
                    {Number(ev.points) > 0
                      ? 'Points recorded'
                      : 'No points recorded'}
                  </p>

                </div>

              ))}

              {events.length === 0 && (
                <EmptyState message="No event records available." />
              )}

            </div>

          )}

        </section>

      )}

    </Shell>
  );
}


/* ============================================================
   ADMIN DASHBOARD
============================================================ */

function AdminDashboard({ profile, onLogout }) {

  const [tab, setTab] = useState('overview');

  const [overview, setOverview] = useState(null);

  const [rankings, setRankings] = useState(null);

  const [myBreakdown, setMyBreakdown] = useState([]);
  const [myTotal, setMyTotal] = useState(0);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState('');

  const [filter, setFilter] = useState('');

  const [rankingFilter, setRankingFilter] = useState('');


  /* ----------------------------------------------------------
     LOAD ADMIN DATA
  ---------------------------------------------------------- */

  const refresh = useCallback(async (showLoading = false) => {

    if (showLoading) {
      setLoading(true);
    }

    try {

      const [ov, rk, myEventsRes] = await Promise.all([
        api.getAdminOverview(profile.AmsaStudentId),
        api.getRankings(profile.AmsaStudentId),
        api.getEvents(profile.AmsaStudentId)
      ]);

      if (ov.success) {
        setOverview(ov);
      } else {
        throw new Error(ov.error || 'Unable to load members.');
      }

      if (rk.success) {
        setRankings(rk);
      } else {
        throw new Error(rk.error || 'Unable to load rankings.');
      }

      if (myEventsRes.success) {
        const ownBreakdown = (myEventsRes.events || [])
          .filter((ev) => Number(ev.points) > 0)
          .map((ev) => ({
            label: ev.eventName,
            category: ev.category,
            points: Number(ev.points)
          }));

        setMyBreakdown(ownBreakdown);
        setMyTotal(ownBreakdown.reduce((sum, item) => sum + item.points, 0));
      }

      setError('');

    } catch (err) {

      setError(err.message || 'Unable to retrieve spreadsheet data.');

    } finally {

      if (showLoading) {
        setLoading(false);
      }

    }

  }, [profile.AmsaStudentId]);


  /* ----------------------------------------------------------
     INITIAL LOAD + AUTOMATIC REFRESH
  ---------------------------------------------------------- */

  useEffect(() => {

    refresh(true);

    const interval = setInterval(() => {
      refresh(false);
    }, 5000);

    return () => clearInterval(interval);

  }, [refresh]);


  /* ----------------------------------------------------------
     MEMBER SEARCH
  ---------------------------------------------------------- */

  const filteredRows = useMemo(() => {

    if (!overview) {
      return [];
    }

    const q = filter.trim().toLowerCase();

    if (!q) {
      return overview.rows || [];
    }

    return (overview.rows || []).filter((r) => {

      return (
        String(r.name || '').toLowerCase().includes(q) ||

        String(r.AmsaStudentId || '').toLowerCase().includes(q) ||

        String(r.committee || '').toLowerCase().includes(q) ||

        String(r.yearLevel || '').toLowerCase().includes(q)

      );

    });

  }, [overview, filter]);


  /* ----------------------------------------------------------
     RANKING SEARCH - MEMBER NAME OR STUDENT ID
  ---------------------------------------------------------- */

  const filteredLocalRankings = useMemo(() => {
    const q = rankingFilter.trim().toLowerCase();
    const rows = rankings?.local || [];

    if (!q) return rows;

    return rows.filter((r) =>
      String(r.name || '').toLowerCase().includes(q) ||
      String(r.AmsaStudentId || '').toLowerCase().includes(q)
    );
  }, [rankings, rankingFilter]);

  const filteredInternationalRankings = useMemo(() => {
    const q = rankingFilter.trim().toLowerCase();
    const rows = rankings?.international || [];

    if (!q) return rows;

    return rows.filter((r) =>
      String(r.name || '').toLowerCase().includes(q) ||
      String(r.AmsaStudentId || '').toLowerCase().includes(q)
    );
  }, [rankings, rankingFilter]);


  return (
    <Shell
      eyebrow="AMSA-Jonelta Admin view"
      title="Members Point Tracker Overview"
      name={profile.name}
      onLogout={onLogout}
    >

      {/* ADMIN NAVIGATION */}

      <nav className="tabbar">

        <button
          className={tab === 'overview' ? 'tab active' : 'tab'}
          onClick={() => setTab('overview')}
        >
          Members &amp; points
        </button>

        <button
          className={tab === 'events' ? 'tab active' : 'tab'}
          onClick={() => setTab('events')}
        >
          Events Overview
        </button>

        <button
          className={tab === 'rankings' ? 'tab active' : 'tab'}
          onClick={() => setTab('rankings')}
        >
          Rankings
        </button>

        <button
          className={tab === 'yourPoints' ? 'tab active' : 'tab'}
          onClick={() => setTab('yourPoints')}
        >
          Your Points
        </button>

      </nav>


      {/* LOADING */}

      {loading && (
        <LoadingState />
      )}


      {/* ERROR */}

      {!loading && error && (

        <section className="panel">

          <div className="auth-error">
            {error}
          </div>

          <button
            className="btn-primary"
            onClick={() => refresh(true)}
          >
            Try again
          </button>

        </section>

      )}


      {/* =====================================================
          ADMIN'S OWN POINTS
      ===================================================== */}

      {!loading && !error && tab === 'yourPoints' && (
        <>
          <section className="profile-card">
            <div>
              <div className="profile-name">{profile.name}</div>
              <div className="profile-meta">
                <span>Admin</span>
                <span className="dot">•</span>
                <span>{profile.AmsaStudentId}</span>
              </div>
            </div>
            <div className="profile-total">
              <div className="profile-total-number">{myTotal}</div>
              <div className="profile-total-label">total points</div>
            </div>
          </section>

          <section className="panel">
            <div className="panel-header-row">
              <h2 className="panel-title">Your event breakdown</h2>
            </div>

            <ul className="breakdown-list">
              {myBreakdown.map((item, index) => (
                <li key={`${item.label}-${index}`} className="breakdown-row">
                  <div>
                    <div className="breakdown-label">{item.label}</div>
                    <div className="breakdown-category">{item.category}</div>
                  </div>
                  <div className="breakdown-points">+{item.points}</div>
                </li>
              ))}
              {myBreakdown.length === 0 && (
                <EmptyState message="No points have been recorded for your account yet." />
              )}
            </ul>
          </section>
        </>
      )}


      {/* =====================================================
          MEMBERS AND POINTS
      ===================================================== */}

      {!loading && !error && tab === 'overview' && overview && (

        <section className="panel">

          <div className="panel-header-row">

            <h2 className="panel-title">
              All members
            </h2>

            <div className="panel-actions">

              <input
                className="search-input"
                placeholder="Search name, ID, or committee"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />

            </div>

          </div>


          <div className="table-scroll">

            <table className="data-table">

              <thead>

                <tr>

                  <th>Name</th>

                  <th>Year level</th>

                  <th>Student ID</th>

                  <th>Status</th>

                  <th>Committee</th>

                  {overview.eventColumns.map((ev) => (

                    <th
                      key={ev.eventId}
                      title={ev.category}
                    >
                      {ev.eventName}
                    </th>

                  ))}

                  <th>Total</th>

                </tr>

              </thead>


              <tbody>

                {filteredRows.map((r) => (

                  <tr key={r.AmsaStudentId}>

                    <td className="cell-strong">
                      {r.name}
                    </td>

                    <td>
                      {r.yearLevel}
                    </td>

                    <td className="cell-mono">
                      {r.AmsaStudentId}
                    </td>

                    <td>
                      <StatusPill status={r.status} />
                    </td>

                    <td>
                      <CommitteeTag committee={r.committee} />
                    </td>


                    {/* DYNAMIC EVENT COLUMNS */}

                    {overview.eventColumns.map((ev) => (

                      <td
                        key={ev.eventId}
                        className="cell-mono cell-center"
                      >

                        {Number(r.points[ev.eventId]) > 0
                          ? `+${r.points[ev.eventId]}`
                          : '—'}

                      </td>

                    ))}


                    <td className="cell-total">
                      {r.total}
                    </td>

                  </tr>

                ))}


                {filteredRows.length === 0 && (

                  <tr>
                    <td
                      colSpan={6 + (overview.eventColumns || []).length}
                      className="muted"
                    >
                      No matching members found.
                    </td>
                  </tr>

                )}

              </tbody>

            </table>

          </div>

          <p className="muted">
            Showing {filteredRows.length} of {overview.rows.length} members.
          </p>

        </section>

      )}


      {/* =====================================================
          EVENTS OVERVIEW
      ===================================================== */}

      {!loading && !error && tab === 'events' && overview && (

        <section className="panel">

          <div className="panel-header-row">

            <h2 className="panel-title">
              Spreadsheet Events
            </h2>

          </div>

          <p className="muted">
            All event headers are automatically retrieved from the
            Members spreadsheet. Add new event columns directly
            in Google Sheets to display them here.
          </p>


          <div className="table-scroll">

            <table className="data-table">

              <thead>

                <tr>
                  <th>Event Name</th>
                  <th>Category</th>
                </tr>

              </thead>


              <tbody>

                {(overview.eventColumns || []).map((ev) => (

                  <tr key={ev.eventId}>

                    <td className="cell-strong">
                      {ev.eventName}
                    </td>

                    <td>
                      <span className="tag tag-category">
                        {ev.category}
                      </span>
                    </td>

                  </tr>

                ))}


                {(!overview.eventColumns ||
                  overview.eventColumns.length === 0) && (

                  <tr>
                    <td colSpan={2} className="muted">
                      No events available.
                    </td>
                  </tr>

                )}

              </tbody>

            </table>

          </div>

        </section>

      )}


      {/* =====================================================
          RANKINGS
      ===================================================== */}

      {!loading && !error && tab === 'rankings' && rankings && (

        <section>

          <div className="panel" style={{ marginBottom: '16px' }}>
            <div className="panel-header-row">
              <h2 className="panel-title">Search rankings</h2>
              <input
                className="search-input"
                placeholder="Search member name or Student ID"
                value={rankingFilter}
                onChange={(e) => setRankingFilter(e.target.value)}
              />
            </div>
          </div>

          <div className="ranking-grid">
            <RankingTable
              title="Local ranking"
              rows={filteredLocalRankings}
            />

            <RankingTable
              title="International ranking"
              rows={filteredInternationalRankings}
            />
          </div>

        </section>

      )}

    </Shell>
  );
}


/* ============================================================
   RANKING TABLE
============================================================ */

function RankingTable({ title, rows }) {

  return (

    <div className="panel">

      <h2 className="panel-title">
        {title}
      </h2>

      <div className="table-scroll">

        <table className="data-table ranking-table">

          <thead>

            <tr>

              <th>Rank</th>

              <th>Name</th>

              <th>Student ID</th>

              <th>Year level</th>

              <th>Committee</th>

              <th>Points</th>

            </tr>

          </thead>


          <tbody>

            {rows.map((r) => (

              <tr key={r.AmsaStudentId}>

                <td>
                  <RankBadge rank={r.rank} />
                </td>

                <td className="cell-strong">
                  {r.name}
                </td>

                <td className="cell-mono">
                  {r.AmsaStudentId}
                </td>

                <td>
                  {r.yearLevel}
                </td>

                <td>
                  <CommitteeTag committee={r.committee} />
                </td>

                <td className="cell-total">
                  {r.total}
                </td>

              </tr>

            ))}


            {rows.length === 0 && (

              <tr>
                <td colSpan={6} className="muted">
                  No members in this category yet.
                </td>
              </tr>

            )}

          </tbody>

        </table>

      </div>

    </div>

  );
}
