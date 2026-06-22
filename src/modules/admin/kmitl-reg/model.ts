import { Elysia, t } from 'elysia';

export const KmitlRegStudentsQuery = t.Object({
  page:     t.Optional(t.Numeric()),
  pageSize: t.Optional(t.Numeric()),
  search:   t.Optional(t.String()),
  group:    t.Optional(t.String()),
  status:   t.Optional(t.String()),
});
export type KmitlRegStudentsQuery = typeof KmitlRegStudentsQuery.static;

export const KmitlRegRegistrarQuery = t.Object({
  level_id:   t.Numeric(),
  admis_year: t.Numeric(),
});
export type KmitlRegRegistrarQuery = typeof KmitlRegRegistrarQuery.static;

export const KmitlRegGradeQuery = t.Object({
  level_id:   t.Numeric(),
  student_id: t.String(),
});
export type KmitlRegGradeQuery = typeof KmitlRegGradeQuery.static;

export const KmitlRegTeachBatchQuery = t.Object({
  subjects: t.String(), // JSON-encoded array of {subject_id, year, semester}
});
export type KmitlRegTeachBatchQuery = typeof KmitlRegTeachBatchQuery.static;

export const KmitlRegModel = new Elysia({ name: 'kmitl-reg.model' })
  .model({
    'kmitl-reg.StudentsQuery':    KmitlRegStudentsQuery,
    'kmitl-reg.RegistrarQuery':   KmitlRegRegistrarQuery,
    'kmitl-reg.GradeQuery':       KmitlRegGradeQuery,
    'kmitl-reg.TeachBatchQuery':  KmitlRegTeachBatchQuery,
  });
