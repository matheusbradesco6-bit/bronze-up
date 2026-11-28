import assert from "node:assert/strict";
import test from "node:test";
import { findCalendarImportClient, getCalendarImportTiming, suggestCalendarImport } from "../src/lib/google-calendar-import-candidates.ts";

const services = [
  { id: "1", name: "UP PHOTON" },
  { id: "2", name: "UP NEON SUNRAY" },
];

test("sugere cliente e serviço a partir de título simples", () => {
  assert.deepEqual(suggestCalendarImport("Pessoa Exemplo (UP NEON SUNRAY)", services), {
    status: "suggested",
    customerName: "Pessoa Exemplo",
    service: services[1],
  });
});

test("respeita acentos e diferenças de maiúsculas", () => {
  assert.equal(suggestCalendarImport("João Exemplo up photon", services).status, "suggested");
});

test("eventos sem serviço ou título exigem revisão", () => {
  assert.equal(suggestCalendarImport("Pessoa Exemplo", services).reason, "service_not_found");
  assert.equal(suggestCalendarImport("", services).reason, "missing_title");
});

test("não confunde partes de palavras com serviços", () => {
  assert.equal(suggestCalendarImport("Pessoa Exemplo UP PHOTONICO", services).reason, "service_not_found");
});

test("não deduz dados quando há serviços ou detalhes ambíguos", () => {
  assert.equal(suggestCalendarImport("Pessoa Exemplo UP PHOTON máquina deitada", services).reason, "ambiguous_service");
  assert.equal(suggestCalendarImport("Pessoa Exemplo UP PHOTON UP NEON SUNRAY", services).reason, "ambiguous_service");
  assert.equal(suggestCalendarImport("UP PHOTON", services).reason, "missing_customer");
});

test("serviços com o mesmo nome exigem revisão", () => {
  assert.equal(suggestCalendarImport("Pessoa Exemplo UP PHOTON", [...services, { id: "3", name: "up photon" }]).reason, "ambiguous_service");
  assert.equal(suggestCalendarImport("UP PHOTON Pessoa UP PHOTON", services).reason, "ambiguous_service");
});

test("reconhece texto Unicode decomposto", () => {
  const result = suggestCalendarImport("Joa\u0303o Exemplo UP PHOTON", services);
  assert.equal(result.status, "suggested");
  assert.equal(result.customerName, "João Exemplo");
});

test("converte horário do Google para o fuso de São Paulo e mantém a duração", () => {
  assert.deepEqual(getCalendarImportTiming("2026-11-24T19:00:00Z", "2026-11-24T20:30:00Z"), {
    status: "valid", date: "2026-11-24", time: "16:00", durationMinutes: 90,
  });
  assert.deepEqual(getCalendarImportTiming("2026-11-25T02:00:00+00:00", "2026-11-25T03:00:00+00:00"), {
    status: "valid", date: "2026-11-24", time: "23:00", durationMinutes: 60,
  });
});

test("eventos sem horário completo ou com datas inválidas exigem revisão", () => {
  assert.equal(getCalendarImportTiming("2026-11-24", "2026-11-25").reason, "all_day_or_missing_time");
  assert.equal(getCalendarImportTiming("2026-02-30T12:00:00Z", "2026-03-02T13:00:00Z").reason, "invalid_time");
  assert.equal(getCalendarImportTiming("2026-11-24T12:00:00", "2026-11-24T13:00:00").reason, "invalid_time");
});

test("não arredonda horários ou durações que a plataforma não aceita", () => {
  assert.equal(getCalendarImportTiming("2026-11-24T12:07:00-03:00", "2026-11-24T13:07:00-03:00").reason, "unsupported_start_time");
  assert.equal(getCalendarImportTiming("2026-11-24T12:00:30-03:00", "2026-11-24T13:00:30-03:00").reason, "unsupported_start_time");
  assert.equal(getCalendarImportTiming("2026-11-24T12:00:00-03:00", "2026-11-24T12:00:30-03:00").reason, "unsupported_duration");
  assert.equal(getCalendarImportTiming("2026-11-24T12:00:00-03:00", "2026-11-24T11:00:00-03:00").reason, "unsupported_duration");
  assert.equal(getCalendarImportTiming("2026-11-24T12:00:00-03:00", "2026-11-25T12:01:00-03:00").reason, "unsupported_duration");
});

test("vincula apenas um nome igual e pede revisão quando houver duplicidade", () => {
  const clients = [{ id: "1", name: "Ana Exemplo" }, { id: "2", name: "Maria Exemplo" }];
  assert.deepEqual(findCalendarImportClient(" ana exemplo ", clients), { status: "matched", id: "1" });
  assert.deepEqual(findCalendarImportClient("Outra Pessoa", clients), { status: "new" });
  assert.deepEqual(findCalendarImportClient("Ana Exemplo", [...clients, { id: "3", name: "ANA EXEMPLO" }]), { status: "review" });
});
