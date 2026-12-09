import { Valyu } from "../src/index";

function makeClient(results: any[] = []) {
  const valyu = new Valyu("val_test");
  const post = jest.fn().mockResolvedValue({
    status: 200,
    data: {
      success: true,
      error: null,
      tx_id: "tx_test",
      query: "cancer immunotherapy",
      results,
      results_by_source: { web: 0, proprietary: 0 },
      total_deduction_dollars: 0,
      total_characters: 0,
    },
  });
  (valyu as any).client = { post };
  return { valyu, post };
}

describe("highlights", () => {
  it("omits highlights when unset or false", async () => {
    const { valyu, post } = makeClient();
    await valyu.search("cancer immunotherapy");
    await valyu.search("cancer immunotherapy", { highlights: false });
    expect(post.mock.calls[0][1]).not.toHaveProperty("highlights");
    expect(post.mock.calls[1][1]).not.toHaveProperty("highlights");
  });

  it("sends true as is", async () => {
    const { valyu, post } = makeClient();
    await valyu.search("cancer immunotherapy", { highlights: true });
    expect(post.mock.calls[0][1].highlights).toBe(true);
  });

  it("maps the object form to snake_case keys", async () => {
    const { valyu, post } = makeClient();
    await valyu.search("cancer immunotherapy", {
      highlights: { maxCharacters: 8000, query: "adverse events" },
    });
    expect(post.mock.calls[0][1].highlights).toEqual({
      max_characters: 8000,
      query: "adverse events",
    });
  });

  it("sends only the keys the caller set", async () => {
    const { valyu, post } = makeClient();
    await valyu.search("q", { highlights: { maxCharacters: 500 } });
    await valyu.search("q", { highlights: { query: "other" } });
    await valyu.search("q", { highlights: {} });
    expect(post.mock.calls[0][1].highlights).toEqual({ max_characters: 500 });
    expect(post.mock.calls[1][1].highlights).toEqual({ query: "other" });
    expect(post.mock.calls[2][1].highlights).toBe(true);
  });

  it("returns a response with highlights and no content", async () => {
    const { valyu } = makeClient([
      {
        title: "Paper",
        url: "https://example.com/p",
        source: "web",
        length: 11,
        price: 0.001,
        highlights: ["first passage", "second"],
        highlight_scores: [0.91, 0.72],
      },
    ]);
    const res = await valyu.search("q", { highlights: true });
    expect(res.success).toBe(true);
    expect(res.results[0].content).toBeUndefined();
    expect(res.results[0].highlights).toEqual(["first passage", "second"]);
    expect(res.results[0].highlight_scores).toEqual([0.91, 0.72]);
  });

  it.each([499, 25001, 1000.5, NaN])(
    "rejects maxCharacters %p without a request",
    async (maxCharacters) => {
      const { valyu, post } = makeClient();
      const res = await valyu.search("q", { highlights: { maxCharacters } });
      expect(res.success).toBe(false);
      expect(res.error).toContain("highlights.maxCharacters");
      expect(post).not.toHaveBeenCalled();
    }
  );

  it("accepts the maxCharacters bounds", async () => {
    const { valyu, post } = makeClient();
    await valyu.search("q", { highlights: { maxCharacters: 500 } });
    await valyu.search("q", { highlights: { maxCharacters: 25000 } });
    expect(post).toHaveBeenCalledTimes(2);
  });

  it("rejects a highlights query over 1000 characters", async () => {
    const { valyu, post } = makeClient();
    const res = await valyu.search("q", {
      highlights: { query: "x".repeat(1001) },
    });
    expect(res.success).toBe(false);
    expect(res.error).toContain("highlights.query");
    expect(post).not.toHaveBeenCalled();
    await valyu.search("q", { highlights: { query: "x".repeat(1000) } });
    expect(post).toHaveBeenCalledTimes(1);
  });

  it.each([
    [{ fastMode: true }, "fastMode"],
    [{ urlOnly: true }, "urlOnly"],
  ])("rejects highlights with %p without a request", async (extra, flag) => {
    const { valyu, post } = makeClient();
    for (const highlights of [true, { maxCharacters: 1000 }] as const) {
      const res = await valyu.search("q", { highlights, ...extra });
      expect(res.success).toBe(false);
      expect(res.error).toBe(`highlights cannot be used with ${flag}`);
    }
    expect(post).not.toHaveBeenCalled();
  });

  it("allows fastMode and urlOnly when highlights is off", async () => {
    const { valyu, post } = makeClient();
    await valyu.search("q", { highlights: false, fastMode: true });
    await valyu.search("q", { urlOnly: true });
    expect(post).toHaveBeenCalledTimes(2);
  });
});
