/**
 * WHO CAN SEE WHAT. Every service starts with getScope(user) so permissions live in one place.
 *   admin   -> every group and every student
 *   teacher -> only groups where group.teacher === account.teacher, and students enrolled in them
 *   parent  -> only their own children (student.parentPhone === account.login) and those children's groups
 */
const repo = require('../repositories');

async function getScope(user) {
  const [allGroups, allStudents] = await Promise.all([repo.groups.list(), repo.students.list()]);
  let groups, students;
  if (user.role === 'admin') {
    groups = allGroups; students = allStudents;
  } else if (user.role === 'teacher') {
    groups = allGroups.filter((g) => g.teacher === user.teacher);
    const ids = groups.map((g) => g.id);
    students = allStudents.filter((s) => s.groups.some((g) => ids.indexOf(g) > -1));
  } else {
    students = allStudents.filter((s) => s.parentPhone === user.login);
    const ids = {};
    students.forEach((s) => s.groups.forEach((g) => { ids[g] = 1; }));
    groups = allGroups.filter((g) => ids[g.id]);
  }
  return {
    user,
    allGroups, allStudents, groups, students,
    groupIds: groups.map((g) => g.id),
    groupIdSet: new Set(groups.map((g) => g.id)),
    studentIdSet: new Set(students.map((s) => s.id)),
    enrolledIn: (gid) => allStudents.filter((s) => s.groups.indexOf(gid) > -1)
  };
}
const isStaff = (user) => user.role !== 'parent';

module.exports = { getScope, isStaff };
