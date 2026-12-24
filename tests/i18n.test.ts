import { renderToStaticMarkup } from "react-dom/server";
import { createElement, Fragment } from "react";
import { expect, test } from "vitest";
import { rich } from "@/components/rich";
import { english, tell, ToldError, translator } from "@/lib/i18n/core";
import { client } from "@/lib/i18n/ur.client";
import { server } from "@/lib/i18n/ur.server";
import { clientKeys, serverKeys } from "./keys";

const slots = (s: string) => (s.match(/\{\w+\}|<\/?\w+>/g) ?? []).sort();

test("every phrase in the code has its Urdu, in the file that serves it", () => {
  expect(clientKeys.size).toBeGreaterThan(200);
  expect(serverKeys.size).toBeGreaterThan(600);
  expect([...clientKeys].filter((k) => !client[k])).toEqual([]);
  expect([...serverKeys].filter((k) => !server[k])).toEqual([]);
});

test("no phrase is left over or written twice", () => {
  expect(Object.keys(client).filter((k) => !clientKeys.has(k))).toEqual([]);
  expect(Object.keys(server).filter((k) => !serverKeys.has(k))).toEqual([]);
});

test("the Urdu keeps every slot and link the English has", () => {
  const off = Object.entries({ ...client, ...server }).filter(([en, ur]) => slots(en).join() !== slots(ur).join());
  expect(off).toEqual([]);
});

test("Latin names and phone numbers are kept apart from the Urdu around them", () => {
  const t = translator("ur", { "Call {phone}": "{phone} پر فون کریں", "{label} is missing.": "{label} رہ گیا ہے۔", Name: "نام" });
  expect(t("Call {phone}", { phone: "+92 42 111" })).toBe("\u2068+92 42 111\u2069 پر فون کریں");
  expect(t("Call {phone}", { phone: 5 })).toBe("5 پر فون کریں");
  expect(t("Not translated##context")).toBe("Not translated");
  const e = new ToldError("{label} is missing.", { label: "Name" });
  expect(e.message).toBe("Name is missing.");
  expect(tell(t, e.msg)).toBe("نام رہ گیا ہے۔");
  expect(english("{n} left", { n: 2 })).toBe("2 left");
});

test("a tag and a slot with the same letter don't swallow each other", () => {
  const out = rich(english, "<b>{service}</b> from {a} to {b}", { b: (w) => createElement("b", null, w) }, { service: "Cut", a: "10:00", b: "10:30" });
  expect(renderToStaticMarkup(createElement(Fragment, null, out))).toBe("<b>Cut</b> from 10:00 to 10:30");
});
