using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

internal static class StartakWindowsJob {
    [StructLayout(LayoutKind.Sequential)] private struct BasicLimit {
        public long PerProcessUserTimeLimit, PerJobUserTimeLimit;
        public uint LimitFlags;
        public UIntPtr MinimumWorkingSetSize, MaximumWorkingSetSize;
        public uint ActiveProcessLimit;
        public UIntPtr Affinity;
        public uint PriorityClass, SchedulingClass;
    }
    [StructLayout(LayoutKind.Sequential)] private struct IoCounters {
        public ulong ReadOperationCount, WriteOperationCount, OtherOperationCount,
            ReadTransferCount, WriteTransferCount, OtherTransferCount;
    }
    [StructLayout(LayoutKind.Sequential)] private struct ExtendedLimit {
        public BasicLimit BasicLimitInformation;
        public IoCounters IoInfo;
        public UIntPtr ProcessMemoryLimit, JobMemoryLimit, PeakProcessMemoryUsed, PeakJobMemoryUsed;
    }
    [StructLayout(LayoutKind.Sequential)] private struct Accounting {
        public long TotalUserTime, TotalKernelTime, ThisPeriodTotalUserTime, ThisPeriodTotalKernelTime;
        public uint TotalPageFaultCount, TotalProcesses, ActiveProcesses, TotalTerminatedProcesses;
    }
    [StructLayout(LayoutKind.Sequential)] private struct StartupInfo {
        public uint cb;
        public IntPtr lpReserved, lpDesktop, lpTitle;
        public uint dwX, dwY, dwXSize, dwYSize, dwXCountChars, dwYCountChars, dwFillAttribute, dwFlags;
        public ushort wShowWindow, cbReserved2;
        public IntPtr lpReserved2, hStdInput, hStdOutput, hStdError;
    }
    [StructLayout(LayoutKind.Sequential)] private struct StartupInfoEx {
        public StartupInfo StartupInfo;
        public IntPtr lpAttributeList;
    }
    [StructLayout(LayoutKind.Sequential)] private struct ProcessInfo {
        public IntPtr hProcess, hThread;
        public uint processId, threadId;
    }
    [DllImport("kernel32.dll", SetLastError=true)] private static extern IntPtr CreateJobObject(IntPtr attributes, string name);
    [DllImport("kernel32.dll", SetLastError=true)] private static extern bool SetInformationJobObject(IntPtr job, int cls, ref ExtendedLimit info, uint len);
    [DllImport("kernel32.dll", SetLastError=true)] private static extern bool QueryInformationJobObject(IntPtr job, int cls, out Accounting info, uint len, IntPtr ret);
    [DllImport("kernel32.dll", SetLastError=true)] private static extern bool InitializeProcThreadAttributeList(IntPtr list, int count, uint flags, ref IntPtr size);
    [DllImport("kernel32.dll", SetLastError=true)] private static extern bool UpdateProcThreadAttribute(IntPtr list, uint flags, IntPtr attribute, IntPtr value, IntPtr size, IntPtr previous, IntPtr returned);
    [DllImport("kernel32.dll")] private static extern void DeleteProcThreadAttributeList(IntPtr list);
    [DllImport("kernel32.dll", SetLastError=true, CharSet=CharSet.Unicode)] private static extern bool CreateProcessW(string app, StringBuilder cmd, IntPtr pa, IntPtr ta, bool inherit, uint flags, IntPtr env, string cwd, ref StartupInfoEx si, out ProcessInfo pi);
    [DllImport("kernel32.dll", SetLastError=true)] private static extern bool CloseHandle(IntPtr handle);
    [DllImport("kernel32.dll")] private static extern IntPtr GetCurrentProcess();
    [DllImport("kernel32.dll", SetLastError=true)] private static extern IntPtr GetStdHandle(int index);
    [DllImport("kernel32.dll", SetLastError=true)] private static extern bool DuplicateHandle(IntPtr sourceProcess, IntPtr source, IntPtr targetProcess, out IntPtr target, uint access, bool inherit, uint options);
    [DllImport("kernel32.dll", SetLastError=true)] private static extern bool GetExitCodeProcess(IntPtr process, out uint code);

    private static void Check(bool ok) { if(!ok) throw new Win32Exception(Marshal.GetLastWin32Error()); }
    private static string Quote(string value) {
        StringBuilder b=new StringBuilder(); b.Append('"'); int slashes=0;
        foreach(char c in value) {
            if(c=='\\') { slashes++; continue; }
            if(c=='"') { b.Append('\\',slashes*2+1); b.Append('"'); }
            else { b.Append('\\',slashes); b.Append(c); }
            slashes=0;
        }
        b.Append('\\',slashes*2); b.Append('"'); return b.ToString();
    }
    public static int Main(string[] args) {
        if(args.Length==0) return 125;
        IntPtr job=IntPtr.Zero, list=IntPtr.Zero, jobPtr=IntPtr.Zero, handlesPtr=IntPtr.Zero;
        bool initialized=false;
        IntPtr[] handles=new IntPtr[3]; ProcessInfo pi=new ProcessInfo();
        try {
            job=CreateJobObject(IntPtr.Zero,null); Check(job!=IntPtr.Zero);
            ExtendedLimit limit=new ExtendedLimit(); limit.BasicLimitInformation.LimitFlags=0x2000; // KILL_ON_JOB_CLOSE
            Check(SetInformationJobObject(job,9,ref limit,(uint)Marshal.SizeOf(typeof(ExtendedLimit))));
            int[] std={-10,-11,-12};
            for(int i=0;i<3;i++) {
                IntPtr source=GetStdHandle(std[i]);
                Check(source!=IntPtr.Zero && source!=new IntPtr(-1));
                Check(DuplicateHandle(GetCurrentProcess(),source,GetCurrentProcess(),out handles[i],0,true,2));
            }
            IntPtr size=IntPtr.Zero; InitializeProcThreadAttributeList(IntPtr.Zero,2,0,ref size);
            Check(size.ToInt64()>0); list=Marshal.AllocHGlobal(size);
            Check(InitializeProcThreadAttributeList(list,2,0,ref size)); initialized=true;
            jobPtr=Marshal.AllocHGlobal(IntPtr.Size); Marshal.WriteIntPtr(jobPtr,job);
            // Atomically assign the child to the job at creation, and inherit only stdio handles.
            Check(UpdateProcThreadAttribute(list,0,new IntPtr(0x0002000D),jobPtr,new IntPtr(IntPtr.Size),IntPtr.Zero,IntPtr.Zero));
            handlesPtr=Marshal.AllocHGlobal(IntPtr.Size*3);
            for(int i=0;i<3;i++) Marshal.WriteIntPtr(handlesPtr,i*IntPtr.Size,handles[i]);
            Check(UpdateProcThreadAttribute(list,0,new IntPtr(0x00020002),handlesPtr,new IntPtr(IntPtr.Size*3),IntPtr.Zero,IntPtr.Zero));
            StartupInfoEx si=new StartupInfoEx(); si.StartupInfo.cb=(uint)Marshal.SizeOf(typeof(StartupInfoEx));
            si.StartupInfo.dwFlags=0x100; si.StartupInfo.hStdInput=handles[0]; si.StartupInfo.hStdOutput=handles[1]; si.StartupInfo.hStdError=handles[2]; si.lpAttributeList=list;
            StringBuilder cmd=new StringBuilder(); foreach(string a in args) { if(cmd.Length>0)cmd.Append(' '); cmd.Append(Quote(a)); }
            Check(CreateProcessW(null,cmd,IntPtr.Zero,IntPtr.Zero,true,0x08080000,IntPtr.Zero,null,ref si,out pi));
            foreach(IntPtr handle in handles) CloseHandle(handle); handles=new IntPtr[3];
            Accounting accounting;
            do { Check(QueryInformationJobObject(job,1,out accounting,(uint)Marshal.SizeOf(typeof(Accounting)),IntPtr.Zero)); if(accounting.ActiveProcesses>0)Thread.Sleep(10); } while(accounting.ActiveProcesses>0);
            uint code; Check(GetExitCodeProcess(pi.hProcess,out code)); return unchecked((int)code);
        } catch(Win32Exception e) { Console.Error.WriteLine("WINDOWS_JOB_CONTAINMENT_FAILED native_code="+e.NativeErrorCode); return 125; }
          catch(Exception) { Console.Error.WriteLine("WINDOWS_JOB_CONTAINMENT_FAILED"); return 125; }
        finally {
            if(job!=IntPtr.Zero)CloseHandle(job);
            if(pi.hProcess!=IntPtr.Zero)CloseHandle(pi.hProcess); if(pi.hThread!=IntPtr.Zero)CloseHandle(pi.hThread);
            foreach(IntPtr handle in handles)if(handle!=IntPtr.Zero)CloseHandle(handle);
            if(initialized)DeleteProcThreadAttributeList(list); if(list!=IntPtr.Zero)Marshal.FreeHGlobal(list);
            if(jobPtr!=IntPtr.Zero)Marshal.FreeHGlobal(jobPtr); if(handlesPtr!=IntPtr.Zero)Marshal.FreeHGlobal(handlesPtr);
        }
    }
}
