const SuperAdmin = () =>
  import(
    /* webpackChunkName: "super-admin" */ '@/features/super/SuperAdminView.vue'
  )

export default [
  {
    path: '/superadmin/users/:userId',
    name: 'SuperAdminUserDetail',
    meta: { authorize: [0] },
    component: () => import(
      /* webpackChunkName: "super-admin" */ '@/features/super/UserDetailView.vue'
    ),
    props: true,
  },
  {
    path: '/superadmin',
    name: 'Super Admin',
    meta: { authorize: [0] },
    component: SuperAdmin,
  },
]
