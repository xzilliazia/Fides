import { renderHook } from "@testing-library/react-native";
import { AppState } from "react-native";
import { useSupabaseRealtime } from "../hooks/useSupabaseRealtime";
import { getSupabaseClient } from "../services/supabase";

jest.mock("../services/supabase", () => ({
  getSupabaseClient: jest.fn(),
}));

const mockedGetSupabaseClient = getSupabaseClient as jest.Mock;

describe("useSupabaseRealtime", () => {
  let handlers: Record<string, () => void>;
  let mockRemoveChannel: jest.Mock;
  let mockSubscribe: jest.Mock;
  let mockChannel: {
    on: jest.Mock;
    subscribe: jest.Mock;
  };
  let appStateListener: ((state: string) => void) | null;
  let mockAppStateRemove: jest.Mock;
  let addEventListenerSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    handlers = {};
    mockRemoveChannel = jest.fn().mockResolvedValue("ok");
    mockSubscribe = jest.fn();
    mockChannel = {
      on: jest.fn((_type, config: { table: string }, cb: () => void) => {
        handlers[config.table] = cb;
        return mockChannel;
      }),
      subscribe: mockSubscribe,
    };
    mockedGetSupabaseClient.mockReturnValue({
      channel: jest.fn().mockReturnValue(mockChannel),
      removeChannel: mockRemoveChannel,
    });

    appStateListener = null;
    mockAppStateRemove = jest.fn();
    addEventListenerSpy = jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation((_event, listener) => {
        appStateListener = listener as (state: string) => void;
        return { remove: mockAppStateRemove } as ReturnType<
          typeof AppState.addEventListener
        >;
      });
  });

  afterEach(() => {
    addEventListenerSpy.mockRestore();
    jest.useRealTimers();
  });

  it("debounces bursts of events across multiple tables into a single sync", async () => {
    const onSync = jest.fn();

    await renderHook(() =>
      useSupabaseRealtime({
        channelName: "test-multi",
        tables: [{ table: "equipment_loans" }, { table: "lab_bookings" }],
        onSync,
        debounceMs: 200,
      }),
    );

    expect(mockSubscribe).toHaveBeenCalledTimes(1);
    handlers.equipment_loans();
    handlers.lab_bookings();
    handlers.equipment_loans();

    expect(onSync).not.toHaveBeenCalled();
    jest.advanceTimersByTime(200);
    expect(onSync).toHaveBeenCalledTimes(1);
  });

  it("does not subscribe when enabled is false", async () => {
    const onSync = jest.fn();

    await renderHook(() =>
      useSupabaseRealtime({
        channelName: "test-disabled",
        tables: [{ table: "equipment" }],
        onSync,
        enabled: false,
      }),
    );

    expect(mockedGetSupabaseClient).not.toHaveBeenCalled();
    expect(mockSubscribe).not.toHaveBeenCalled();
  });

  it("syncs when the app returns to active state and cleans up on unmount", async () => {
    const onSync = jest.fn();

    const { unmount } = await renderHook(() =>
      useSupabaseRealtime({
        channelName: "test-lifecycle",
        tables: [{ table: "notifications", filter: "user_id=eq.u1" }],
        onSync,
        debounceMs: 150,
      }),
    );

    appStateListener?.("background");
    jest.advanceTimersByTime(150);
    expect(onSync).not.toHaveBeenCalled();

    appStateListener?.("active");
    jest.advanceTimersByTime(150);
    expect(onSync).toHaveBeenCalledTimes(1);

    // Trigger an event right before unmount to ensure pending timers are cleared.
    handlers.notifications();
    await unmount();
    jest.advanceTimersByTime(200);

    expect(onSync).toHaveBeenCalledTimes(1);
    expect(mockAppStateRemove).toHaveBeenCalledTimes(1);
    expect(mockRemoveChannel).toHaveBeenCalledWith(mockChannel);
  });
});
