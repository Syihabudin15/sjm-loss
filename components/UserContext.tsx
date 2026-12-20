"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { IUser } from "@/libs/IInterfaces";

const userContext = createContext<IUser | undefined>(undefined);
export const UserProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<IUser>();
  const pathname = usePathname();

  const getData = () => {
    fetch("/api/auth")
      .then((res) => res.json())
      .then((res) => {
        if (res.status === 200) {
          setUser({
            id: res.data.id,
            fullname: res.data.fullname,
            username: res.data.username,
            password: "",
            email: res.data.email,
            phone: res.data.phone,
            target: res.data.target,
            status: res.data.status,
            created_at: res.data.created_at,
            updated_at: res.data.updated_at,
            Role: res.data.Role,
            faceVerified: res.data.face_verified === true,
            roleId: res.data.roleId,
            area: res.data.area,
            nip: res.data.nip,
            position: res.data.position,
            sumdan: res.data.sumdan,
            cabang: res.data.cabang,
            sumdanId: res.data.sumdanId || null,
            cabangId: res.data.cabangId,
            start_pkwt: res.data.start_pkwt,
            end_pkwt: res.data.end_pkwt,
            pkwt_status: res.data.pkwt_status,
            nik: res.data.nik,
            c_fee_nominal: res.data.c_fee_nominal,
            c_fee_percent: res.data.c_fee_percent,
            c_ned: res.data.c_ned,
            c_salary: res.data.c_salary,
            file_ktp: res.data.file_ktp,
            file_cv: res.data.file_cv,
            approv_status: res.data.approv_status,
            agentFrontingId: res.data.agentFrontingId,
            payOfficeId: res.data.payOfficeId ?? null,
          });
          if (pathname === "/") {
            window && window.location.replace("/dashboard");
          }
        } else {
          if (pathname !== "/" && pathname !== "/tamu") {
            window && window.location.replace("/");
          }
        }
      })
      .catch((err) => {
        console.log(err);
      });
  };
  useEffect(() => {
    getData();
  }, []);

  return (
    <userContext.Provider value={user as IUser}>
      {children}
    </userContext.Provider>
  );
};

export const useUser = () => useContext(userContext);
