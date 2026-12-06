import examData from '../../data/vstep.json';
import { vstepExamSchema } from '../../data/schema';

/** The VSTEP practice tests, checked against the format when the page loads. */
export const exams = vstepExamSchema.array().parse(examData);
