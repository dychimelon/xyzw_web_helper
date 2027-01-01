import assert from "node:assert/strict";
import test from "node:test";
import {
  createEmptyMeritBookState,
  createMeritRoom,
  ensureWeekBoard,
  extractNightmareStarCount,
  formatPower,
  getWeekInfo,
  loadMeritBookState,
  mergeScannedTeamIntoBoard,
  MERIT_BOOK_STORAGE_KEY,
  normalizeMeritBookState,
  normalizeRoleTeamsResponse,
  normalizeTeamInfoResponse,
  removeRoomFromBoard,
  roomTotalStars,
  saveMeritBookState,
  setRoomLeader,
  setTokenStar,
  toRoleIdNumber,
} from "../src/utils/meritBook.js";

test("getWeekInfo uses Monday through Sunday and keeps the same week code", () => {
  assert.equal(getWeekInfo(new Date(2026, 11, 21)).key, "261221");
  assert.equal(getWeekInfo(new Date(2026, 11, 27)).key, "261221");
  assert.equal(getWeekInfo(new Date(2026, 11, 21)).label, "12月21日-12月27日");
  const crossYear = getWeekInfo(new Date(2026, 11, 31));
  assert.equal(crossYear.key, "261228");
  assert.equal(crossYear.label, "12月28日-1月3日");
});

test("scanning the same game room updates it instead of creating a duplicate", () => {
  const board = ensureWeekBoard(createEmptyMeritBookState(), "261221");
  const tokens = [
    { id: "leader", roleId: 20 },
    { id: "member", roleId: 10 },
  ];
  const room = mergeScannedTeamIntoBoard(
    board,
    {
      teamId: "N1",
      teamCfgId: 5,
      leaderId: "20",
      members: [{ roleId: "20" }, { roleId: "10" }],
    },
    tokens,
  );
  room.entries.member = 123;
  room.prepared.member = 456;

  mergeScannedTeamIntoBoard(
    board,
    {
      teamId: "N1",
      teamCfgId: 5,
      leaderId: "20",
      members: [{ roleId: "20" }],
    },
    tokens,
  );

  assert.equal(board.rooms.length, 1);
  assert.equal(board.rooms[0], room);
  assert.deepEqual(room.memberTokenIds, ["leader"]);
  assert.deepEqual(room.entries, {});
  assert.deepEqual(room.prepared, {});
});

test("a recorded room leader must be a member and removing the room clears it", () => {
  const board = ensureWeekBoard(createEmptyMeritBookState(), "261221");
  const room = createMeritRoom({
    id: "a",
    leaderTokenId: "t1",
    memberTokenIds: ["t2"],
  });
  board.rooms.push(room);

  assert.equal(setRoomLeader(board, "a", "t2"), true);
  assert.equal(room.leaderTokenId, "t2");
  assert.equal(setRoomLeader(board, "a", "missing"), false);
  assert.equal(removeRoomFromBoard(board, "a"), true);
  assert.deepEqual(board.rooms, []);
});

test("read star counts are non-negative and room totals follow members", () => {
  const board = ensureWeekBoard(createEmptyMeritBookState(), "261221");
  const room = createMeritRoom({
    id: "a",
    memberTokenIds: ["t1", "t2", "t3"],
  });
  board.rooms.push(room);

  assert.equal(setTokenStar(board, "t1", "21"), true);
  assert.equal(setTokenStar(board, "t2", 23.8), true);
  assert.equal(setTokenStar(board, "t3", -1), false);
  assert.equal(setTokenStar(board, "t2", "abc"), false);
  assert.equal(roomTotalStars(board, room), 44);
});

test("team info response normalization accepts wrapped and direct payloads", () => {
  const payload = {
    teamInfo: {
      teamId: "N11951724",
      teamCfgId: 7,
      setting: { name: "测试房间" },
      leaderId: 647885581,
      state: 2,
      fightRoleBase: [
        {
          roleId: 647885581,
          name: "队长",
          power: 8937000000,
          prepared: 1,
        },
        { roleId: 111, name: "队员", power: 120000, prepared: 0 },
      ],
    },
  };
  const normalized = normalizeTeamInfoResponse(payload);
  assert.deepEqual(normalized, {
    teamId: "N11951724",
    teamCfgId: 7,
    name: "测试房间",
    leaderId: "647885581",
    state: 2,
    members: [
      {
        roleId: "647885581",
        name: "队长",
        headImg: "",
        power: 8937000000,
        prepared: true,
        locked: false,
        serverId: "",
      },
      {
        roleId: "111",
        name: "队员",
        headImg: "",
        power: 120000,
        prepared: false,
        locked: false,
        serverId: "",
      },
    ],
  });
  assert.equal(
    normalizeTeamInfoResponse({
      matchTeamData: { teamId: "N2", leaderId: 3, fightRoleBase: [] },
    }).teamId,
    "N2",
  );
  assert.equal(normalizeTeamInfoResponse({ code: 0 }), null);
});

test("nightmare star team timestamps drive prepared and locked states", () => {
  const now = new Date(2027, 0, 1, 12, 0, 0);
  const preparedAt = Math.floor(
    new Date(2027, 0, 1, 10, 0, 0).getTime() / 1000,
  );
  const currentLockedAt = Math.floor(
    new Date(2026, 11, 30, 9, 0, 0).getTime() / 1000,
  );
  const oldPreparedAt = Math.floor(
    new Date(2026, 11, 20, 10, 0, 0).getTime() / 1000,
  );
  const remote = normalizeTeamInfoResponse(
    {
      teamInfo: {
        teamId: "N6",
        leaderId: 2,
        fightRoleBase: [
          {
            roleId: 1,
            name: "已准备已录入",
            power: 100,
            prepared: preparedAt,
            lockedTime: currentLockedAt,
          },
          {
            roleId: 2,
            name: "队长",
            power: 200,
            prepared: 0,
            lockedTime: 0,
          },
          {
            roleId: 3,
            name: "上周的准备已过期",
            power: 300,
            prepared: oldPreparedAt,
          },
        ],
      },
    },
    now.getTime(),
  );
  assert.equal(remote.members[0].prepared, true);
  assert.equal(remote.members[0].locked, true);
  assert.equal(remote.members[1].prepared, true);
  assert.equal(remote.members[1].locked, false);
  assert.equal(remote.members[2].prepared, false);
  assert.equal(remote.members[2].locked, false);
});

test("state normalization drops corrupt rooms and preserves valid weekly data", () => {
  const normalized = normalizeMeritBookState({
    weeks: {
      261221: {
        rooms: [
          {
            id: "a",
            teamId: "N1",
            leaderTokenId: "t1",
            memberTokenIds: ["t1", "t1", "t2"],
            entries: { t1: 123, bad: 0 },
            prepared: { t2: "456" },
            remote: {
              fetchedAt: 999,
              teamId: "N1",
              leaderId: 10,
              state: 1,
              members: [{ roleId: 10, name: "队长", prepared: 1 }],
            },
          },
          { id: "", teamId: "bad" },
        ],
        stars: { t1: "18", t2: -2, t3: "x" },
      },
      bad: { rooms: [] },
    },
  });
  assert.deepEqual(normalized.weeks["261221"].rooms, [
    {
      id: "a",
      name: "",
      teamId: "N1",
      teamCfgId: null,
      leaderTokenId: "t1",
      memberTokenIds: ["t1", "t2"],
      remote: {
        fetchedAt: 999,
        teamId: "N1",
        teamCfgId: null,
        name: "",
        leaderId: "10",
        state: 1,
        members: [
          {
            roleId: "10",
            name: "队长",
            headImg: "",
            power: 0,
            prepared: true,
            locked: false,
            serverId: "",
          },
        ],
      },
      entries: { t1: 123 },
      prepared: { t2: "456" },
    },
  ]);
  assert.deepEqual(normalized.weeks["261221"].stars, { t1: 18 });
  assert.equal(normalized.weeks.bad, undefined);
});

test("storage round-trips and invalid JSON falls back to an empty board", () => {
  const values = new Map();
  const storage = {
    getItem(key) {
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      values.set(key, value);
    },
  };
  const state = createEmptyMeritBookState();
  ensureWeekBoard(state, "261221").stars.t1 = 24;
  assert.equal(saveMeritBookState(state, storage), true);
  assert.equal(values.has(MERIT_BOOK_STORAGE_KEY), true);
  assert.deepEqual(loadMeritBookState(storage), state);

  values.set(MERIT_BOOK_STORAGE_KEY, "{broken");
  assert.deepEqual(loadMeritBookState(storage), createEmptyMeritBookState());
});

test("protocol number and power formatting guard invalid display values", () => {
  assert.equal(toRoleIdNumber("647885581"), 647885581);
  assert.equal(toRoleIdNumber(0), null);
  assert.equal(toRoleIdNumber("abc"), null);
  assert.equal(formatPower(8937000000), "89.37亿");
  assert.equal(formatPower(120000), "12.0万");
  assert.equal(formatPower(0), "-");
});

test("role team response normalization extracts unique rooms", () => {
  assert.deepEqual(
    normalizeRoleTeamsResponse({
      roleMTData: {
        gDMTData: [
          { teamId: "N1", teamCfgId: 5 },
          { teamId: "N1", teamCfgId: 5 },
          { teamId: "", teamCfgId: 6 },
          { teamId: "N2", teamCfgId: 6 },
        ],
      },
    }),
    [
      { teamId: "N1", teamCfgId: 5 },
      { teamId: "N2", teamCfgId: 6 },
    ],
  );
  assert.deepEqual(normalizeRoleTeamsResponse({ gDMTData: [] }), []);
  assert.deepEqual(
    normalizeRoleTeamsResponse({
      roleMTData: {
        gDMTData: {
          5: { teamId: "N3", teamCfgId: 5 },
          6: { teamId: "N4", teamCfgId: 6 },
        },
      },
    }),
    [
      { teamId: "N3", teamCfgId: 5 },
      { teamId: "N4", teamCfgId: 6 },
    ],
  );
  assert.deepEqual(
    normalizeRoleTeamsResponse({
      roleMTData: {
        gDMTData: new Map([["5", { teamId: "N5", teamCfgId: 5 }]]),
      },
    }),
    [{ teamId: "N5", teamCfgId: 5 }],
  );
});

test("nightmare star count sums completed stars from roleNMExt", () => {
  assert.equal(
    extractNightmareStarCount({
      roleNMExt: {
        starBossCompleteMap: {
          1: { 0: true, 1: true, 2: false },
          2: { 0: true, 1: 0 },
        },
      },
    }),
    3,
  );
  assert.equal(
    extractNightmareStarCount({
      data: {
        roleNMExt: {
          starBossCompleteMap: new Map([["1", new Map([[0, true]])]]),
        },
      },
    }),
    1,
  );
  assert.equal(
    extractNightmareStarCount({ roleNMExt: { totalStarCount: 17 } }),
    17,
  );
  assert.equal(extractNightmareStarCount({ roleNMExt: {} }), null);
});

test("a scanned game room fills local members and the matching game leader", () => {
  const board = ensureWeekBoard(createEmptyMeritBookState(), "261221");
  const tokens = [
    { id: "leader", roleId: 20 },
    { id: "member", roleId: 10 },
    { id: "outsider", roleId: 30 },
  ];
  const room = mergeScannedTeamIntoBoard(
    board,
    {
      teamId: "N1",
      teamCfgId: 5,
      name: "一队",
      leaderId: "20",
      state: 2,
      members: [
        { roleId: "10", name: "队员", power: 100, prepared: false },
        { roleId: "20", name: "队长", power: 200, prepared: true },
      ],
    },
    tokens,
    999,
  );
  assert.equal(room.teamCfgId, 5);
  assert.equal(room.name, "一队");
  assert.deepEqual(room.memberTokenIds, ["member", "leader"]);
  assert.equal(room.leaderTokenId, "leader");
  assert.equal(room.remote.fetchedAt, 999);
  assert.equal(room.remote.members.length, 2);
});
