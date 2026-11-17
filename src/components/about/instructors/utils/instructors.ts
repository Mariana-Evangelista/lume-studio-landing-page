import { INSTRUCTOR_PORTRAITS } from "../../../../config/instructors";
import type {
  InstructorContent,
  InstructorView,
} from "../../../../types/about-instructors";

/**
 * Binds each PageSpec profile to the portrait confirmed for that instructor.
 * The portrait map is name-keyed, so order in the PageSpec is never trusted.
 */
export const buildInstructors = (
  instructors: readonly InstructorContent[],
): readonly InstructorView[] =>
  instructors.map((instructor) => {
    const image = INSTRUCTOR_PORTRAITS[instructor.name];

    if (!image) {
      throw new Error(
        `No portrait is confirmed for instructor "${instructor.name}". Add it to INSTRUCTOR_PORTRAITS in src/config/instructors.ts.`,
      );
    }

    return { ...instructor, image };
  });
